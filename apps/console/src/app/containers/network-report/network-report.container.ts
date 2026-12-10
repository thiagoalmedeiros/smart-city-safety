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
      const inLayer = edges.filter((edge) => edge.layer === layer);
      const metres = inLayer.reduce((sum, edge) => sum + edge.lengthM, 0);
      return { label: LAYER_LABELS[layer], edges: inLayer.length, km: (metres / 1000).toFixed(2) };
    });
  });

  protected readonly nodes = computed<NodeRow[]>(() => {
    const nodes = this.api.graph()?.nodes ?? [];
    return nodes
      .map((node) => ({ node, kind: kindOf(node) }))
      .filter(
        (entry): entry is { node: GraphNode; kind: Omit<NodeRow, 'id' | 'position'> } =>
          entry.kind !== null,
      )
      .sort((firstEntry, secondEntry) =>
        firstEntry.node.id.localeCompare(secondEntry.node.id, undefined, { numeric: true }),
      )
      .map(({ node, kind }) => ({
        id: node.id,
        position: `${Math.round(node.x)} m, ${Math.round(node.y)} m`,
        ...kind,
      }));
  });
}

function kindOf(node: GraphNode): Omit<NodeRow, 'id' | 'position'> | null {
  if (node.intersection) return { kind: 'Intersection', tone: 'accent' };
  if (node.crossing) return { kind: 'Crosswalk', tone: 'info' };
  if (node.levelCrossing) return { kind: 'Level crossing', tone: 'warn' };
  return null;
}
