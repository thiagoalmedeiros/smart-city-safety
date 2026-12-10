import { DatabaseSync } from 'node:sqlite';
import type { Layer, UrbanGraph } from './graph.ts';
import type { Mode } from './modes.ts';

export interface EdgeRow {
  id: string;
  layer: Layer;
  from: string;
  to: string;
  lengthM: number;
}

export interface Frame {
  tick: number;
  agentId: number;
  mode: Mode;
  x: number;
  y: number;
  edgeId: string;
}

export interface Counts {
  nodes: number;
  edges: number;
  agents: number;
  frames: number;
}

const SCHEMA = `
  CREATE TABLE nodes (id TEXT PRIMARY KEY, x REAL NOT NULL, y REAL NOT NULL, intersection INTEGER NOT NULL);
  CREATE TABLE edges (id TEXT PRIMARY KEY, layer TEXT NOT NULL, from_node TEXT NOT NULL REFERENCES nodes(id),
                      to_node TEXT NOT NULL REFERENCES nodes(id), length_m REAL NOT NULL);
  CREATE INDEX edges_layer ON edges(layer, id);
  CREATE TABLE agents (id INTEGER PRIMARY KEY, mode TEXT NOT NULL);
  CREATE TABLE frames (tick INTEGER NOT NULL, agent_id INTEGER NOT NULL REFERENCES agents(id), mode TEXT NOT NULL,
                       x REAL NOT NULL, y REAL NOT NULL, edge_id TEXT NOT NULL, PRIMARY KEY (tick, agent_id));
`;

export class SimDatabase {
  private readonly db: DatabaseSync;

  constructor() {
    this.db = new DatabaseSync(':memory:');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
  }

  location(): string {
    const row = this.db.prepare('PRAGMA database_list').get() as { file: string };
    return row.file === '' ? ':memory:' : row.file;
  }

  insertGraph(graph: UrbanGraph): void {
    const insertNode = this.db.prepare('INSERT INTO nodes VALUES (?, ?, ?, ?)');
    const insertEdge = this.db.prepare('INSERT INTO edges VALUES (?, ?, ?, ?, ?)');
    this.transaction(() => {
      for (const node of graph.nodes) {
        insertNode.run(node.id, node.x, node.y, node.intersection ? 1 : 0);
      }
      for (const edge of graph.edges) {
        insertEdge.run(edge.id, edge.layer, edge.from, edge.to, edge.lengthM);
      }
    });
  }

  insertAgent(agent: { id: number; mode: Mode }): void {
    this.db.prepare('INSERT INTO agents VALUES (?, ?)').run(agent.id, agent.mode);
  }

  insertFrames(frames: Frame[]): void {
    const insert = this.db.prepare('INSERT INTO frames VALUES (?, ?, ?, ?, ?, ?)');
    this.transaction(() => {
      for (const frame of frames) {
        insert.run(frame.tick, frame.agentId, frame.mode, frame.x, frame.y, frame.edgeId);
      }
    });
  }

  pruneFramesBefore(tick: number): void {
    this.db.prepare('DELETE FROM frames WHERE tick < ?').run(tick);
  }

  edge(id: string): EdgeRow | null {
    const row = this.db
      .prepare(
        'SELECT id, layer, from_node AS "from", to_node AS "to", length_m AS lengthM FROM edges WHERE id = ?',
      )
      .get(id);
    return (row as EdgeRow | undefined) ?? null;
  }

  edgeIdsByLayer(layer: Layer): string[] {
    const rows = this.db.prepare('SELECT id FROM edges WHERE layer = ? ORDER BY rowid').all(layer);
    return rows.map((row) => (row as { id: string }).id);
  }

  intersectionCount(): number {
    return this.scalar('SELECT count(*) AS count FROM nodes WHERE intersection = 1');
  }

  frames(fromTick: number, toTick: number): Frame[] {
    const rows = this.db
      .prepare(
        `SELECT tick, agent_id AS agentId, mode, x, y, edge_id AS edgeId FROM frames
         WHERE tick BETWEEN ? AND ? ORDER BY tick, agent_id`,
      )
      .all(fromTick, toTick);
    return rows.map((row) => ({ ...(row as unknown as Frame) }));
  }

  counts(): Counts {
    return {
      nodes: this.scalar('SELECT count(*) AS count FROM nodes'),
      edges: this.scalar('SELECT count(*) AS count FROM edges'),
      agents: this.scalar('SELECT count(*) AS count FROM agents'),
      frames: this.scalar('SELECT count(*) AS count FROM frames'),
    };
  }

  close(): void {
    this.db.close();
  }

  private scalar(sql: string): number {
    return (this.db.prepare(sql).get() as { count: number }).count;
  }

  private transaction(work: () => void): void {
    this.db.exec('BEGIN');
    try {
      work();
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}

export function openDatabase(): SimDatabase {
  return new SimDatabase();
}
