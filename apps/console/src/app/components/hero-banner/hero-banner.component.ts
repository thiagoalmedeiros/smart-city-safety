import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'scs-hero-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero-banner.component.html',
  styleUrl: './hero-banner.component.css',
})
export class HeroBannerComponent {
  readonly eyebrow = input<string>('');
  readonly heading = input.required<string>();
  readonly text = input<string>('');
}
