import { Component, computed, inject } from '@angular/core';
import {
  LayerTableComponent,
  type LayerRow,
} from '../../components/layer-table/layer-table.component';
import { NodeTableComponent, type NodeRow } from '../../components/node-table/node-table.component';
import { LAYERS, type GraphNode, type Layer } from '../../models/sim.model';
import { SimApiService } from '../../services/sim-api.service';

const LAYER_LABELS: Record<Layer, string> = {
  road: 'Roads',
  sidewalk: 'Sidewalks',
  bike: 'Bike paths',
  crosswalk: 'Crosswalks',
  rail: 'Rail',
};

// Per-layer totals and the nodes of interest in the loaded graph.
@Component({
  selector: 'scs-network-report',
  imports: [LayerTableComponent, NodeTableComponent],
  templateUrl: './network-report.container.html',
  styleUrl: './network-report.container.css',
})
export class NetworkReportContainer {
  protected readonly api = inject(SimApiService);

  protected readonly layers = computed<LayerRow[]>(() => {
    const edges = this.api.graph()?.edges ?? [];
    return LAYERS.map((layer) => {
      const inLayer = edges.filter((e) => e.layer === layer);
      const metres = inLayer.reduce((sum, e) => sum + e.lengthM, 0);
      return { label: LAYER_LABELS[layer], edges: inLayer.length, km: (metres / 1000).toFixed(2) };
    });
  });

  protected readonly nodes = computed<NodeRow[]>(() => {
    const nodes = this.api.graph()?.nodes ?? [];
    return nodes
      .map((n) => ({ n, kind: kindOf(n) }))
      .filter((r): r is { n: GraphNode; kind: Omit<NodeRow, 'id' | 'position'> } => r.kind !== null)
      .sort((a, b) => a.n.id.localeCompare(b.n.id, undefined, { numeric: true }))
      .map(({ n, kind }) => ({
        id: n.id,
        position: `${Math.round(n.x)} m, ${Math.round(n.y)} m`,
        ...kind,
      }));
  });
}

function kindOf(n: GraphNode): Omit<NodeRow, 'id' | 'position'> | null {
  if (n.intersection) return { kind: 'Intersection', tone: 'accent' };
  if (n.crossing) return { kind: 'Crosswalk', tone: 'info' };
  if (n.levelCrossing) return { kind: 'Level crossing', tone: 'warn' };
  return null;
}
