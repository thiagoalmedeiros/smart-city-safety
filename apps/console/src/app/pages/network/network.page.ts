import { Component } from '@angular/core';
import { NetworkReportContainer } from '../../containers/network-report/network-report.container';

@Component({
  selector: 'scs-network-page',
  imports: [NetworkReportContainer],
  templateUrl: './network.page.html',
  styleUrl: './network.page.css',
})
export class NetworkPage {}
