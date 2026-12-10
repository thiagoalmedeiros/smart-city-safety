import type { Routes } from '@angular/router';

// Every route lazy-loads a page from pages/; `heading` titles the top bar.
export const routes: Routes = [
  {
    path: '',
    title: 'Live map · Smart City Safety',
    data: { heading: 'Live map', subtitle: 'The demo district, updated ten times a second' },
    loadComponent: () => import('./pages/live-map/live-map.page').then((m) => m.LiveMapPage),
  },
  {
    path: 'network',
    title: 'Network · Smart City Safety',
    data: { heading: 'Network', subtitle: 'Layers and nodes of the urban graph' },
    loadComponent: () => import('./pages/network/network.page').then((m) => m.NetworkPage),
  },
  {
    path: 'platform',
    title: 'Platform · Smart City Safety',
    data: {
      heading: 'Platform',
      subtitle: 'Every module of the LiDAR & Video Perception-to-Signal Engine',
    },
    loadComponent: () => import('./pages/platform/platform.page').then((m) => m.PlatformPage),
  },
  { path: '**', redirectTo: '' },
];
