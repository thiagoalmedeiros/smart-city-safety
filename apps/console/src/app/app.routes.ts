import type { Routes } from '@angular/router';

// Every route lazy-loads a page from pages/; `heading` titles the top bar.
export const routes: Routes = [
  {
    path: '',
    title: 'Live map · Corridor Control',
    data: { heading: 'Live map', subtitle: 'Agents on the corridor, updated ten times a second' },
    loadComponent: () => import('./pages/live-map/live-map.page').then((m) => m.LiveMapPage),
  },
  {
    path: 'network',
    title: 'Network · Corridor Control',
    data: { heading: 'Network', subtitle: 'Layers and nodes of the urban graph' },
    loadComponent: () => import('./pages/network/network.page').then((m) => m.NetworkPage),
  },
  { path: '**', redirectTo: '' },
];
