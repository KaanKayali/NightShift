import { Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { AppTabContext } from './app';
import { SleepWeekChartComponent } from './sleep-week-chart.component';

@Component({
  selector: 'app-statistics-tab',
  templateUrl: './statistics-tab.component.html',
  imports: [FormsModule, SleepWeekChartComponent]
})
export class StatisticsTabComponent {
  @Input({ required: true }) context!: AppTabContext;
}
