import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Mode } from '../../models/sim.model';

export interface LegendItem {
  mode: Mode;
  label: string;
  count: number;
}

@Component({
  selector: 'scs-mode-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mode-legend.component.html',
  styleUrl: './mode-legend.component.css',
})
export class ModeLegendComponent {
  readonly items = input.required<readonly LegendItem[]>();
}
