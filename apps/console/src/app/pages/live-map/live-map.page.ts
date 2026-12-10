import { Component } from '@angular/core';
import { LiveOverviewContainer } from '../../containers/live-overview/live-overview.container';

@Component({
  selector: 'scs-live-map-page',
  imports: [LiveOverviewContainer],
  templateUrl: './live-map.page.html',
  styleUrl: './live-map.page.css',
})
export class LiveMapPage {}
