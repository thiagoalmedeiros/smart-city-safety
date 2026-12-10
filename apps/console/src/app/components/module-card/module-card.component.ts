import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface ModuleCardView {
  name: string;
  summary: string;
  statusLabel: string;
  tone: 'live' | 'progress' | 'planned';
  milestones: string;
}

@Component({
  selector: 'scs-module-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './module-card.component.html',
  styleUrl: './module-card.component.css',
})
export class ModuleCardComponent {
  readonly module = input.required<ModuleCardView>();
}
