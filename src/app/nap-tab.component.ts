import { Component, Input } from '@angular/core';
import type { AppTabContext } from './app';

@Component({
  selector: 'app-nap-tab',
  templateUrl: './nap-tab.component.html'
})
export class NapTabComponent {
  @Input({ required: true }) context!: AppTabContext;
}
