import { Component } from '@angular/core';
import { PlatformOverviewContainer } from '../../containers/platform-overview/platform-overview.container';

@Component({
  selector: 'scs-platform-page',
  imports: [PlatformOverviewContainer],
  templateUrl: './platform.page.html',
  styleUrl: './platform.page.css',
})
export class PlatformPage {}
