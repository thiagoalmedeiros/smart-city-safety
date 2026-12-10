import { Component, computed, inject } from '@angular/core';
import { HeroBannerComponent } from '../../components/hero-banner/hero-banner.component';
import { KpiCardComponent } from '../../components/kpi-card/kpi-card.component';
import { MapCanvasComponent } from '../../components/map-canvas/map-canvas.component';
import {
  ModeLegendComponent,
  type LegendItem,
} from '../../components/mode-legend/mode-legend.component';
import { MODES, type Mode, type ModeCounts } from '../../models/sim.model';
import { SimApiService } from '../../services/sim-api.service';

const MODE_LABELS: Record<Mode, string> = {
  vehicle: 'Vehicles',
  bike: 'Bikes',
  pedestrian: 'Pedestrians',
  tram: 'Trams',
};
const NONE = '—';

@Component({
  selector: 'scs-live-overview',
  imports: [HeroBannerComponent, KpiCardComponent, MapCanvasComponent, ModeLegendComponent],
  templateUrl: './live-overview.container.html',
  styleUrl: './live-overview.container.css',
})
export class LiveOverviewContainer {
  protected readonly api = inject(SimApiService);

  protected readonly agents = computed(() => this.api.state()?.agents ?? []);

  protected readonly figures = computed(() => {
    const summary = this.api.summary();
    return [
      { label: 'Agents moving', value: summary ? String(total(summary.agents)) : NONE },
      { label: 'Trips completed', value: summary ? String(total(summary.trips)) : NONE },
      { label: 'Intersections', value: summary ? String(summary.intersections) : NONE },
      { label: 'Simulated time', value: summary ? clock(summary.simTimeS) : NONE },
    ];
  });

  protected readonly legend = computed<LegendItem[]>(() => {
    const summary = this.api.summary();
    return summary
      ? MODES.map((mode) => ({ mode, label: MODE_LABELS[mode], count: summary.agents[mode] }))
      : [];
  });
}

function total(counts: ModeCounts): number {
  return MODES.reduce((sum, mode) => sum + counts[mode], 0);
}

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
