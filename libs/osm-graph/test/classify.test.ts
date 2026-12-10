import { describe, expect, it } from 'vitest';
import { classifyWay, roadAttributes } from '../src/classify.ts';

describe('classifyWay', () => {
  it('REQ-OSM-006 puts drivable highways in the road layer', () => {
    for (const highway of [
      'motorway',
      'trunk',
      'primary',
      'secondary_link',
      'tertiary',
      'unclassified',
      'residential',
      'living_street',
      'service',
    ]) {
      expect(classifyWay({ highway }), highway).toEqual(['road']);
    }
  });

  it('REQ-OSM-006 recognises cycleways and bike-designated paths', () => {
    expect(classifyWay({ highway: 'cycleway' })).toEqual(['bike']);
    expect(classifyWay({ highway: 'path', bicycle: 'designated' })).toEqual(['bike']);
  });

  it('REQ-OSM-006 separates crosswalks from sidewalks', () => {
    expect(classifyWay({ highway: 'footway', footway: 'crossing' })).toEqual(['crosswalk']);
    expect(classifyWay({ highway: 'path', footway: 'crossing' })).toEqual(['crosswalk']);
    expect(classifyWay({ highway: 'footway', footway: 'sidewalk' })).toEqual(['sidewalk']);
    expect(classifyWay({ highway: 'pedestrian' })).toEqual(['sidewalk']);
    expect(classifyWay({ highway: 'path' })).toEqual(['sidewalk']);
    expect(classifyWay({ highway: 'steps' })).toEqual(['sidewalk']);
  });

  it('REQ-OSM-006 recognises rail and allows a way in two layers', () => {
    for (const railway of ['rail', 'tram', 'light_rail', 'subway', 'narrow_gauge']) {
      expect(classifyWay({ railway }), railway).toEqual(['rail']);
    }
    expect(classifyWay({ highway: 'residential', railway: 'tram' })).toEqual(['road', 'rail']);
  });

  it('REQ-OSM-006 ignores ways that are in no layer', () => {
    expect(classifyWay({ building: 'yes' })).toEqual([]);
    expect(classifyWay({ highway: 'proposed' })).toEqual([]);
    expect(classifyWay({ railway: 'abandoned' })).toEqual([]);
    expect(classifyWay({})).toEqual([]);
  });
});

describe('roadAttributes', () => {
  it('REQ-OSM-007 reads one-way flags, including implied one-way roads', () => {
    expect(roadAttributes({ highway: 'residential' }).oneway).toBe(0);
    expect(roadAttributes({ highway: 'residential', oneway: 'yes' }).oneway).toBe(1);
    expect(roadAttributes({ highway: 'residential', oneway: 'true' }).oneway).toBe(1);
    expect(roadAttributes({ highway: 'residential', oneway: '1' }).oneway).toBe(1);
    expect(roadAttributes({ highway: 'residential', oneway: '-1' }).oneway).toBe(-1);
    expect(roadAttributes({ highway: 'residential', oneway: 'reverse' }).oneway).toBe(-1);
    expect(roadAttributes({ highway: 'motorway' }).oneway).toBe(1);
    expect(roadAttributes({ highway: 'primary', junction: 'roundabout' }).oneway).toBe(1);
    expect(roadAttributes({ highway: 'motorway', oneway: 'no' }).oneway).toBe(0);
  });

  it('REQ-OSM-007 uses lanes:forward and lanes:backward when present', () => {
    const r = roadAttributes({
      highway: 'primary',
      lanes: '5',
      'lanes:forward': '3',
      'lanes:backward': '2',
    });
    expect(r.lanes).toEqual({ forward: 3, backward: 2 });
  });

  it('REQ-OSM-007 splits a lane total by direction', () => {
    expect(roadAttributes({ highway: 'primary', lanes: '4' }).lanes).toEqual({
      forward: 2,
      backward: 2,
    });
    expect(roadAttributes({ highway: 'primary', lanes: '3' }).lanes).toEqual({
      forward: 2,
      backward: 1,
    });
    expect(roadAttributes({ highway: 'primary', lanes: '2', oneway: 'yes' }).lanes).toEqual({
      forward: 2,
      backward: 0,
    });
    expect(roadAttributes({ highway: 'primary', lanes: '2', oneway: '-1' }).lanes).toEqual({
      forward: 0,
      backward: 2,
    });
  });

  it('REQ-OSM-007 defaults to one lane per open direction', () => {
    expect(roadAttributes({ highway: 'residential' }).lanes).toEqual({ forward: 1, backward: 1 });
    expect(roadAttributes({ highway: 'residential', oneway: 'yes' }).lanes).toEqual({
      forward: 1,
      backward: 0,
    });
    expect(roadAttributes({ highway: 'residential', lanes: 'lots' }).lanes).toEqual({
      forward: 1,
      backward: 1,
    });
  });

  it('REQ-OSM-008 reads painted bike lanes per direction', () => {
    expect(roadAttributes({ highway: 'secondary' }).bikeLane).toEqual({
      forward: false,
      backward: false,
    });
    expect(roadAttributes({ highway: 'secondary', cycleway: 'lane' }).bikeLane).toEqual({
      forward: true,
      backward: true,
    });
    expect(roadAttributes({ highway: 'secondary', 'cycleway:both': 'track' }).bikeLane).toEqual({
      forward: true,
      backward: true,
    });
    expect(roadAttributes({ highway: 'secondary', 'cycleway:right': 'lane' }).bikeLane).toEqual({
      forward: true,
      backward: false,
    });
    expect(
      roadAttributes({ highway: 'secondary', 'cycleway:left': 'shared_lane' }).bikeLane,
    ).toEqual({
      forward: false,
      backward: true,
    });
    expect(roadAttributes({ highway: 'secondary', cycleway: 'no' }).bikeLane).toEqual({
      forward: false,
      backward: false,
    });
  });

  it('REQ-OSM-008 reads sidewalks, the highway type and the speed limit', () => {
    expect(roadAttributes({ highway: 'secondary', sidewalk: 'both' }).sidewalk).toBe('both');
    expect(roadAttributes({ highway: 'secondary', sidewalk: 'right' }).sidewalk).toBe('right');
    expect(roadAttributes({ highway: 'secondary', sidewalk: 'separate' }).sidewalk).toBeNull();
    expect(roadAttributes({ highway: 'secondary' }).sidewalk).toBeNull();
    expect(roadAttributes({ highway: 'secondary', maxspeed: '50' })).toMatchObject({
      highway: 'secondary',
      maxspeedKmh: 50,
    });
    expect(roadAttributes({ highway: 'secondary', maxspeed: '30 mph' }).maxspeedKmh).toBeCloseTo(
      48.28,
      1,
    );
    expect(roadAttributes({ highway: 'secondary', maxspeed: 'walk' }).maxspeedKmh).toBeNull();
  });
});
