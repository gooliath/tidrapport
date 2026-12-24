import { describe, expect, it } from 'vitest';
import { easterSunday, isReminderDay, swedishHolidays } from '../../src/lib/holidays';

const WEEKDAYS = [1, 2, 3, 4, 5];

describe('svenska röda dagar', () => {
  it.each([
    [2024, '2024-03-31'],
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
    [2038, '2038-04-25'],
  ])('påskdagen %i', (year, date) => expect(easterSunday(year)).toBe(date));

  it('rörliga helger 2027', () => {
    const days = [...swedishHolidays(2027)].map(([d, n]) => `${d} ${n}`);
    expect(days).toEqual([
      '2027-01-01 Nyårsdagen',
      '2027-01-06 Trettondedag jul',
      '2027-03-26 Långfredagen',
      '2027-03-28 Påskdagen',
      '2027-03-29 Annandag påsk',
      '2027-05-01 Första maj',
      '2027-05-06 Kristi himmelsfärdsdag',
      '2027-05-16 Pingstdagen',
      '2027-06-06 Sveriges nationaldag',
      '2027-06-25 Midsommarafton',
      '2027-06-26 Midsommardagen',
      '2027-11-06 Alla helgons dag',
      '2027-12-24 Julafton',
      '2027-12-25 Juldagen',
      '2027-12-26 Annandag jul',
      '2027-12-31 Nyårsafton',
    ]);
  });

  it('påminner bara på valda arbetsdagar som inte är röda', () => {
    expect(isReminderDay('2026-12-23', WEEKDAYS)).toBe(true);
    expect(isReminderDay('2026-12-24', WEEKDAYS)).toBe(false);
    expect(isReminderDay('2027-01-06', WEEKDAYS)).toBe(false);
    expect(isReminderDay('2027-01-09', WEEKDAYS)).toBe(false); // lördag
    expect(isReminderDay('2027-01-08', [1, 2, 3, 4])).toBe(false); // ledig fredag
  });
});
