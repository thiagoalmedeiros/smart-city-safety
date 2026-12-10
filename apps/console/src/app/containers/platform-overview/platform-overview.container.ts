import { Component, computed, inject } from '@angular/core';
import { KpiCardComponent } from '../../components/kpi-card/kpi-card.component';
import {
  ModuleCardComponent,
  type ModuleCardView,
} from '../../components/module-card/module-card.component';
import {
  LAYER_ORDER,
  type ModuleStatus,
  type PlatformLayer,
  type PlatformModule,
} from '../../models/platform.model';
import { PlatformCatalogService } from '../../services/platform-catalog.service';

const STATUS: Record<ModuleStatus, { label: string; tone: ModuleCardView['tone'] }> = {
  live: { label: 'Live', tone: 'live' },
  'in-progress': { label: 'In progress', tone: 'progress' },
  planned: { label: 'Planned', tone: 'planned' },
};

interface LayerGroup {
  id: PlatformLayer;
  label: string;
  modules: ModuleCardView[];
}

// Every module of the LiDAR & Video Perception-to-Signal Engine, grouped by layer, with a status summary.
@Component({
  selector: 'scs-platform-overview',
  imports: [KpiCardComponent, ModuleCardComponent],
  templateUrl: './platform-overview.container.html',
  styleUrl: './platform-overview.container.css',
})
export class PlatformOverviewContainer {
  private readonly catalog = inject(PlatformCatalogService);

  protected readonly groups = computed<LayerGroup[]>(() => {
    const modules = this.catalog.modules();
    return LAYER_ORDER.map(({ id, label }) => ({
      id,
      label,
      modules: modules.filter((m) => m.layer === id).map(toView),
    })).filter((g) => g.modules.length > 0);
  });

  protected readonly figures = computed(() => {
    const modules = this.catalog.modules();
    const count = (status: ModuleStatus) =>
      String(modules.filter((m) => m.status === status).length);
    return [
      { label: 'Modules', value: String(modules.length) },
      { label: 'Live', value: count('live') },
      { label: 'In progress', value: count('in-progress') },
      { label: 'Planned', value: count('planned') },
    ];
  });
}

function toView(m: PlatformModule): ModuleCardView {
  return {
    name: m.name,
    summary: m.summary,
    statusLabel: STATUS[m.status].label,
    tone: STATUS[m.status].tone,
    milestones: m.milestones.join(' · '),
  };
}
