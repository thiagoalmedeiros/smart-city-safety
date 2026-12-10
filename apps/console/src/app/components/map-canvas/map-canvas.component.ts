import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  input,
  viewChild,
} from '@angular/core';
import { LAYERS, MODES, type AgentPosition, type UrbanGraph } from '../../models/sim.model';
import { drawScene, fitView, graphBounds, type MapPalette } from './map-render';

@Component({
  selector: 'scs-map-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './map-canvas.component.html',
  styleUrl: './map-canvas.component.css',
})
export class MapCanvasComponent {
  readonly graph = input.required<UrbanGraph | null>();
  readonly agents = input.required<readonly AgentPosition[]>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect(() => {
      this.draw();
    });
    effect((onCleanup) => {
      const el = this.canvas().nativeElement;
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.draw());
      observer.observe(el);
      onCleanup(() => observer.disconnect());
    });
  }

  private draw(): void {
    const graph = this.graph();
    const agents = this.agents();
    if (graph === null) return;
    const el = this.canvas().nativeElement;
    const ctx = el.getContext('2d');
    if (ctx === null) return;
    const width = (el.width = Math.max(el.clientWidth, 320) * devicePixelRatio);
    const height = (el.height = Math.max(el.clientHeight, 200) * devicePixelRatio);
    const view = fitView(graphBounds(graph), width, height);
    drawScene(ctx, view, width, height, graph, agents, readPalette(el));
  }
}

function readPalette(el: HTMLElement): MapPalette {
  const css = getComputedStyle(el);
  const token = (name: string) => css.getPropertyValue(`--scs-${name}`).trim();
  return {
    background: token('map-bg'),
    intersection: token('map-intersection'),
    layers: Object.fromEntries(
      LAYERS.map((layer) => [layer, token(`layer-${layer}`)]),
    ) as MapPalette['layers'],
    modes: Object.fromEntries(
      MODES.map((mode) => [mode, token(`mode-${mode}`)]),
    ) as MapPalette['modes'],
  };
}
