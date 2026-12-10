export interface SleepRecord {
  date: string;
  bedtime: string;
  wakeTime: string;
  durationHours: number;
  eveningScore: number;
  morningScore: number;
  description?: string;
}
