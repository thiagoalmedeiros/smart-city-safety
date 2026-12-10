import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { SimState, SimSummary, UrbanGraph } from '../models/sim.model';
import { SimApiService } from './sim-api.service';

const GRAPH: UrbanGraph = { schema: 'urban-graph/1', source: 'test.osm', nodes: [], edges: [] };
const STATE: SimState = { tick: 3, agents: [{ id: 1, mode: 'tram', x: 1, y: 2 }] };
const SUMMARY = { tick: 3, simTimeS: 0.3, intersections: 12 } as SimSummary;

function setup() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const service = TestBed.inject(SimApiService);
  const http = TestBed.inject(HttpTestingController);
  return { service, http };
}

function pending(http: HttpTestingController, url: string) {
  return http.match((request) => request.url === url);
}

describe('SimApiService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('REQ-CON-003 loads the graph once and exposes state and summary as signals', () => {
    const { service, http } = setup();
    expect(service.status()).toBe('connecting');
    http.expectOne('/api/graph').flush(GRAPH);
    http.expectOne('/api/state').flush(STATE);
    http.expectOne('/api/summary').flush(SUMMARY);
    expect(service.graph()).toEqual(GRAPH);
    expect(service.state()).toEqual(STATE);
    expect(service.summary()).toEqual(SUMMARY);
    expect(service.status()).toBe('live');
    vi.advanceTimersByTime(1000);
    expect(pending(http, '/api/graph')).toHaveLength(0);
  });

  it('REQ-CON-003 polls state every 100 ms and the summary every second', () => {
    const { http } = setup();
    http.expectOne('/api/graph').flush(GRAPH);
    http.expectOne('/api/state').flush(STATE);
    http.expectOne('/api/summary').flush(SUMMARY);
    let stateCalls = 0;
    let summaryCalls = 0;
    for (let index = 0; index < 10; index++) {
      vi.advanceTimersByTime(100);
      for (const request of pending(http, '/api/state')) {
        stateCalls++;
        request.flush(STATE);
      }
      for (const request of pending(http, '/api/summary')) {
        summaryCalls++;
        request.flush(SUMMARY);
      }
    }
    expect(stateCalls).toBe(10);
    expect(summaryCalls).toBe(1);
  });

  it('REQ-CON-003 skips a poll while the previous request is still running', () => {
    const { http } = setup();
    http.expectOne('/api/graph').flush(GRAPH);
    const slow = http.expectOne('/api/state');
    vi.advanceTimersByTime(300);
    expect(pending(http, '/api/state')).toHaveLength(0);
    slow.flush(STATE);
    vi.advanceTimersByTime(100);
    expect(pending(http, '/api/state')).toHaveLength(1);
  });

  it('REQ-CON-003 goes offline after a failed request and back to live on the next success', () => {
    const { service, http } = setup();
    http.expectOne('/api/graph').flush(GRAPH);
    http.expectOne('/api/state').flush('down', { status: 502, statusText: 'Bad Gateway' });
    expect(service.status()).toBe('offline');
    vi.advanceTimersByTime(100);
    http.expectOne('/api/state').flush(STATE);
    expect(service.status()).toBe('live');
  });

  it('REQ-CON-003 retries the graph with each summary poll until it loads', () => {
    const { service, http } = setup();
    http.expectOne('/api/graph').error(new ProgressEvent('error'));
    http.expectOne('/api/summary').flush(SUMMARY);
    expect(service.graph()).toBeNull();
    vi.advanceTimersByTime(1000);
    http.expectOne('/api/graph').flush(GRAPH);
    expect(service.graph()).toEqual(GRAPH);
    pending(http, '/api/summary').forEach((request) => request.flush(SUMMARY));
    vi.advanceTimersByTime(1000);
    expect(pending(http, '/api/graph')).toHaveLength(0);
  });

  it('REQ-CON-003 exposes readonly signals and keeps status out of live while graph is null', () => {
    const { service, http } = setup();
    expect('set' in service.graph).toBe(false);
    expect('set' in service.state).toBe(false);
    expect('set' in service.summary).toBe(false);
    expect('set' in service.status).toBe(false);
    http.expectOne('/api/state').flush(STATE);
    http.expectOne('/api/summary').flush(SUMMARY);
    expect(service.graph()).toBeNull();
    expect(service.status()).toBe('connecting');
    http.expectOne('/api/graph').error(new ProgressEvent('error'));
    expect(service.status()).toBe('offline');
    vi.advanceTimersByTime(100);
    http.expectOne('/api/state').flush(STATE);
    expect(service.status()).toBe('offline');
    vi.advanceTimersByTime(900);
    http.expectOne('/api/graph').flush(GRAPH);
    expect(service.status()).toBe('live');
    pending(http, '/api/state').forEach((request) => request.flush(STATE));
    pending(http, '/api/summary').forEach((request) => request.flush(SUMMARY));
  });

  it('REQ-CON-003 stops polling when the app is destroyed', () => {
    const { http } = setup();
    http.match(() => true).forEach((request) => request.flush({}));
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(2000);
    expect(http.match(() => true)).toHaveLength(0);
  });
});
