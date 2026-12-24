import { isReminderDay } from '../src/lib/holidays';
import type { ISODate } from '../src/lib/time';

export const REMINDER_HOUR = 17;

/** Datum och timme i Sverige, oavsett sommar- eller vintertid. */
export function swedishTime(now: Date): { date: ISODate; hour: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Stockholm',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

export function shouldRemind(now: Date, workdays: number[]): boolean {
  const { date, hour } = swedishTime(now);
  return hour === REMINDER_HOUR && isReminderDay(date, workdays);
}
