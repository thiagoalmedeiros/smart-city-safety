import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface NodeRow {
  id: string;
  position: string;
  kind: string;
  tone: 'accent' | 'info' | 'warn';
}

@Component({
  selector: 'scs-node-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './node-table.component.html',
  styleUrl: './node-table.component.css',
})
export class NodeTableComponent {
  readonly rows = input.required<readonly NodeRow[]>();
}
