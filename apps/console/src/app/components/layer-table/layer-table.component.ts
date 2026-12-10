import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface LayerRow {
  label: string;
  edges: number;
  km: string;
}

@Component({
  selector: 'scs-layer-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './layer-table.component.html',
  styleUrl: './layer-table.component.css',
})
export class LayerTableComponent {
  readonly rows = input.required<readonly LayerRow[]>();
}
