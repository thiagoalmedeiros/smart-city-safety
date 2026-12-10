import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LAYERS,
  SCHEMA,
  XmlSyntaxError,
  buildUrbanGraph,
  classifyWay,
  parseOsm,
  parseXml,
  roadAttributes,
  validateUrbanGraph,
  type UrbanGraph,
} from '../src/index.ts';
import { osmXml } from './helpers.ts';

function validGraph(): UrbanGraph {
  const xml = osmXml({ '1': [0, 0], '2': [50, 0] }, [
    { id: '10', refs: ['1', '2'], tags: { highway: 'residential' } },
  ]);
  return buildUrbanGraph(parseOsm(xml), { source: 'test.osm' });
}

function mutateGraph(mutator: (graphRecord: Record<string, unknown>) => void): unknown {
  const copy = structuredClone(validGraph()) as unknown as Record<string, unknown>;
  mutator(copy);
  return copy;
}

describe('public ESM exports and validateUrbanGraph', () => {
  it('REQ-OSM-013 exposes public ESM functions, constants and package exports', () => {
    expect(SCHEMA).toBe('urban-graph/1');
    expect(LAYERS).toEqual(['road', 'bike', 'crosswalk', 'sidewalk', 'rail']);
    expect(typeof parseXml).toBe('function');
    expect(typeof XmlSyntaxError).toBe('function');
    expect(typeof parseOsm).toBe('function');
    expect(typeof classifyWay).toBe('function');
    expect(typeof roadAttributes).toBe('function');
    expect(typeof buildUrbanGraph).toBe('function');
    expect(typeof validateUrbanGraph).toBe('function');

    const packageJson = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as Record<string, unknown>;
    expect(packageJson.main).toBe('./dist/index.js');
    expect(packageJson.types).toBe('./dist/index.d.ts');
    expect(packageJson.exports).toEqual({
      '.': {
        types: './dist/index.d.ts',
        default: './dist/index.js',
      },
    });
    expect(packageJson.files).toEqual(['dist']);
  });

  it('REQ-OSM-013 validates a well-formed urban-graph/1 document', () => {
    const graph = validGraph();
    expect(validateUrbanGraph(graph)).toBe(graph);
  });

  it('REQ-OSM-013 rejects bad schemas, non-objects and missing arrays', () => {
    expect(() => validateUrbanGraph(null)).toThrow(/not an object/);
    expect(() => validateUrbanGraph([])).toThrow(/not an object/);
    expect(() => validateUrbanGraph('bad')).toThrow(/not an object/);
    expect(() =>
      validateUrbanGraph(mutateGraph((graphRecord) => (graphRecord.schema = 'urban-graph/2'))),
    ).toThrow(/expected schema urban-graph\/1/);
    expect(() => validateUrbanGraph({ schema: 'urban-graph/1' })).toThrow(/nodes and edges/);
  });

  it('REQ-OSM-013 rejects null/non-object entries, duplicate IDs and bad node coordinates', () => {
    expect(() =>
      validateUrbanGraph(
        mutateGraph((graphRecord) => ((graphRecord.nodes as unknown[])[0] = null)),
      ),
    ).toThrow(/node must be an object/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.nodes as Record<string, unknown>[])[0]!.id = ''),
        ),
      ),
    ).toThrow(/missing id/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph((graphRecord) => {
          const nodes = graphRecord.nodes as Record<string, unknown>[];
          nodes.push({ ...nodes[0] });
        }),
      ),
    ).toThrow(/duplicate node id/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.nodes as Record<string, unknown>[])[0]!.x = Infinity),
        ),
      ),
    ).toThrow(/bad coordinate/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph((graphRecord) => ((graphRecord.edges as unknown[])[0] = null)),
      ),
    ).toThrow(/edge must be an object/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.edges as Record<string, unknown>[])[0]!.id = ''),
        ),
      ),
    ).toThrow(/missing id/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph((graphRecord) => {
          const edges = graphRecord.edges as Record<string, unknown>[];
          edges.push({ ...edges[0] });
        }),
      ),
    ).toThrow(/duplicate edge id/);
  });

  it('REQ-OSM-013 rejects unknown layers/nodes, non-finite/negative lengths, bad shapes and missing road', () => {
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.edges as Record<string, unknown>[])[0]!.layer = 'canal'),
        ),
      ),
    ).toThrow(/unknown layer canal/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.edges as Record<string, unknown>[])[0]!.to = 'missing'),
        ),
      ),
    ).toThrow(/unknown node missing/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) =>
            ((graphRecord.edges as Record<string, unknown>[])[0]!.lengthM = Infinity),
        ),
      ),
    ).toThrow(/bad length/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.edges as Record<string, unknown>[])[0]!.lengthM = -1),
        ),
      ),
    ).toThrow(/bad length/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.edges as Record<string, unknown>[])[0]!.shape = [[0, 0]]),
        ),
      ),
    ).toThrow(/bad shape/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) =>
            ((graphRecord.edges as Record<string, unknown>[])[0]!.shape = [null, [1, 1]]),
        ),
      ),
    ).toThrow(/bad shape/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => ((graphRecord.edges as Record<string, unknown>[])[0]!.road = null),
        ),
      ),
    ).toThrow(/missing road attributes/);
    expect(() =>
      validateUrbanGraph(
        mutateGraph(
          (graphRecord) => delete (graphRecord.edges as Record<string, unknown>[])[0]!.road,
        ),
      ),
    ).toThrow(/missing road attributes/);
  });
});
