import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';
import { StatusBadgeComponent } from './components/status-badge/status-badge.component';
import { SimApiService } from './services/sim-api.service';

interface Heading {
  heading: string;
  subtitle: string;
}

// App shell: frosted sidebar, sticky top bar and the router outlet.
@Component({
  selector: 'scs-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, StatusBadgeComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly router = inject(Router);
  protected readonly api = inject(SimApiService);

  protected readonly nav = [
    { path: '/', label: 'Live map', exact: true },
    { path: '/network', label: 'Network', exact: false },
    { path: '/platform', label: 'Platform', exact: false },
  ];

  protected readonly page = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => headingOf(this.router.routerState.snapshot.root)),
    ),
    { initialValue: { heading: '', subtitle: '' } },
  );
}

function headingOf(route: ActivatedRouteSnapshot): Heading {
  let deepest = route;
  while (deepest.firstChild !== null) deepest = deepest.firstChild;
  return {
    heading: (deepest.data['heading'] as string | undefined) ?? '',
    subtitle: (deepest.data['subtitle'] as string | undefined) ?? '',
  };
}
