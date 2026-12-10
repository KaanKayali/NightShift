import { Component, Input } from '@angular/core';
import { SleepRecord } from './sleep-record.model';

interface SleepChartDay {
  date: string;
  label: string;
  record: SleepRecord | null;
  barHeight: string;
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
}

function weekStart(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

@Component({
  selector: 'app-sleep-week-chart',
  templateUrl: './sleep-week-chart.component.html',
  styleUrl: './sleep-week-chart.component.scss'
})
export class SleepWeekChartComponent {
  @Input({ required: true }) records: SleepRecord[] = [];
  @Input() sleepNeedHours = 8;
  @Input() language: 'en' | 'de' = 'en';
  @Input() noNightsLabel = '';
  @Input() previousWeekLabel = '';
  @Input() nextWeekLabel = '';
  @Input() baselineLabel = '';
  @Input() barsLabel = '';

  protected displayedWeekStart = weekStart(new Date());

  protected get chartDays(): SleepChartDay[] {
    const recordsByDate = new Map(this.records.map(record => [record.date, record]));
    const locale = this.language === 'de' ? 'de-DE' : 'en-US';
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(this.displayedWeekStart);
      date.setDate(date.getDate() + index);
      const dateKey = localDateKey(date);
      const record = recordsByDate.get(dateKey) ?? null;
      const label = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric' }).format(date);
      const height = record ? Math.min(100, Math.max(0, record.durationHours / 10 * 100)) : 0;
      return { date: dateKey, label, record, barHeight: `${height}%` };
    });
  }

  protected get baselineRatio(): string {
    return `${Math.min(10, Math.max(0, this.sleepNeedHours)) / 10}`;
  }

  protected get weekRangeLabel(): string {
    const locale = this.language === 'de' ? 'de-DE' : 'en-US';
    const end = new Date(this.displayedWeekStart);
    end.setDate(end.getDate() + 6);
    const formatter = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
    const startLabel = formatter.format(this.displayedWeekStart);
    const endLabel = formatter.format(end);
    return `${startLabel} – ${endLabel}`;
  }

  protected get canGoToPreviousWeek(): boolean {
    const firstRecord = this.records.reduce((earliest, record) =>
      record.date < earliest ? record.date : earliest, this.records[0]?.date ?? '');
    return !!firstRecord && this.displayedWeekStart.getTime() > this.dateKeyWeekStart(firstRecord).getTime();
  }

  protected get canGoToNextWeek(): boolean {
    return this.displayedWeekStart.getTime() < weekStart(new Date()).getTime();
  }

  protected changeWeek(direction: -1 | 1): void {
    if (direction < 0 && !this.canGoToPreviousWeek) {
      return;
    }
    if (direction > 0 && !this.canGoToNextWeek) {
      return;
    }
    const next = new Date(this.displayedWeekStart);
    next.setDate(next.getDate() + direction * 7);
    this.displayedWeekStart = next;
  }

  protected formatDuration(hours: number): string {
    const totalMinutes = Math.round(hours * 60);
    const wholeHours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes === 0 ? `${wholeHours}h` : `${wholeHours}h ${minutes}m`;
  }

  protected get ariaWeekLabel(): string {
    return this.language === 'de' ? `Woche ${this.weekRangeLabel}` : `Week ${this.weekRangeLabel}`;
  }

  private dateKeyWeekStart(dateKey: string): Date {
    const [year, month, day] = dateKey.split('-').map(Number);
    return weekStart(new Date(year, month - 1, day));
  }
}
