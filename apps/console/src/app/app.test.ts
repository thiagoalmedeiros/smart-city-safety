import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

async function boot(url: string) {
  TestBed.configureTestingModule({
    providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(App);
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  await fixture.whenStable();
  return {
    fixture,
    router,
    el: fixture.nativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
  };
}

const heading = (el: HTMLElement) => el.querySelector('.topbar h1')?.textContent?.trim();

describe('App shell', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('REQ-CON-001 shows the product name, tagline and links to Live map, Network and Platform', async () => {
    const { el } = await boot('/');
    expect(el.querySelector('.sidebar .brand-name')?.textContent?.trim()).toBe('Smart City Safety');
    expect(el.querySelector('.sidebar .brand-sub')?.textContent?.trim()).toBe(
      'LiDAR & Video Perception-to-Signal Engine',
    );
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.sidebar nav a')].map((anchor) => [
      anchor.textContent?.trim(),
      anchor.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Live map', '/'],
      ['Network', '/network'],
      ['Platform', '/platform'],
    ]);
  });

  it('REQ-CON-001 titles the top bar after the current page and marks the active link', async () => {
    const { el, fixture, router } = await boot('/');
    expect(heading(el)).toBe('Live map');
    expect(el.querySelector('scs-live-map-page')).not.toBeNull();
    await router.navigateByUrl('/network');
    await fixture.whenStable();
    expect(heading(el)).toBe('Network');
    expect(el.querySelector('scs-network-page')).not.toBeNull();
    expect(el.querySelector('.sidebar nav a.active')?.textContent?.trim()).toBe('Network');
    await router.navigateByUrl('/platform');
    await fixture.whenStable();
    expect(heading(el)).toBe('Platform');
    expect(el.querySelector('.topbar .subtitle')?.textContent?.trim()).toBe(
      'Every module of the LiDAR & Video Perception-to-Signal Engine',
    );
    expect(el.querySelector('scs-platform-page')).not.toBeNull();
  });

  it('REQ-CON-001 sends an unknown path to the Live map', async () => {
    const { el, router } = await boot('/no/such/page');
    expect(router.url).toBe('/');
    expect(heading(el)).toBe('Live map');
  });

  it('REQ-CON-001 shows the connection badge in the top bar', async () => {
    const { el, fixture, http } = await boot('/network');
    expect(el.querySelector('.topbar scs-status-badge')?.textContent?.trim()).toBe('Connecting…');
    http
      .match('/api/graph')
      .forEach((request) =>
        request.flush({ schema: 'urban-graph/1', source: 't', nodes: [], edges: [] }),
      );
    http.match('/api/state').forEach((request) => request.flush({ tick: 1, agents: [] }));
    await fixture.whenStable();
    expect(el.querySelector('.topbar scs-status-badge')?.textContent?.trim()).toBe('Live');
    http
      .match('/api/summary')
      .forEach((request) => request.flush('down', { status: 503, statusText: 'Down' }));
    await fixture.whenStable();
    expect(el.querySelector('.topbar scs-status-badge')?.textContent?.trim()).toBe('Offline');
  });

  it('REQ-CON-001 lazy-loads a page for every route', async () => {
    for (const route of routes) {
      if (route.redirectTo !== undefined) continue;
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      const page = (await route.loadComponent!()) as { name: string };
      expect(page.name, route.path).toMatch(/Page$/);
    }
  });
});
