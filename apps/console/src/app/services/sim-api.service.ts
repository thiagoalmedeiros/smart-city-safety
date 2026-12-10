import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal, type WritableSignal } from '@angular/core';
import type { ConnectionStatus, SimState, SimSummary, UrbanGraph } from '../models/sim.model';

const STATE_EVERY_MS = 100;
const SUMMARY_EVERY_MS = 1000;

// Reads the simulation API (kb/contracts/sim-api-v1.md) and keeps the latest answers in signals.
@Injectable({ providedIn: 'root' })
export class SimApiService {
  private readonly http = inject(HttpClient);

  readonly graph = signal<UrbanGraph | null>(null);
  readonly state = signal<SimState | null>(null);
  readonly summary = signal<SimSummary | null>(null);
  readonly status = signal<ConnectionStatus>('connecting');

  private graphLoading = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.loadGraph();
    const stopState = this.poll('/api/state', this.state, STATE_EVERY_MS);
    const stopSummary = this.poll('/api/summary', this.summary, SUMMARY_EVERY_MS, () =>
      this.loadGraph(),
    );
    destroyRef.onDestroy(() => {
      stopState();
      stopSummary();
    });
  }

  private loadGraph(): void {
    if (this.graph() !== null || this.graphLoading) return;
    this.graphLoading = true;
    this.http.get<UrbanGraph>('/api/graph').subscribe({
      next: (graph) => {
        this.graphLoading = false;
        this.graph.set(graph);
        this.status.set('live');
      },
      error: () => {
        this.graphLoading = false;
        this.status.set('offline');
      },
    });
  }

  // Requests `url` now and then every `everyMs`, skipping a beat while a request is in flight.
  private poll<T>(
    url: string,
    target: WritableSignal<T | null>,
    everyMs: number,
    onTick?: () => void,
  ): () => void {
    let busy = false;
    const run = () => {
      onTick?.();
      if (busy) return;
      busy = true;
      this.http.get<T>(url).subscribe({
        next: (value) => {
          busy = false;
          target.set(value);
          this.status.set('live');
        },
        error: () => {
          busy = false;
          this.status.set('offline');
        },
      });
    };
    run();
    const timer = setInterval(run, everyMs);
    return () => clearInterval(timer);
  }
}
