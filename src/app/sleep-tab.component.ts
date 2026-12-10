import { Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { AppTabContext } from './app';

@Component({
  selector: 'app-sleep-tab',
  templateUrl: './sleep-tab.component.html',
  imports: [FormsModule]
})
export class SleepTabComponent {
  @Input({ required: true }) context!: AppTabContext;
}
