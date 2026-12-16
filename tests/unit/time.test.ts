import { describe, expect, it } from 'vitest';
import {
  addDays, addMonths, eachDay, endOfISOWeek, endOfMonth, formatDayLong, formatDayShort, formatHM, formatHours,
  formatHoursNumber, isValidISODate, isoWeek, parseDuration, startOfISOWeek, stepMinutes, sumMinutes,
} from '../../src/lib/time';

describe('ISO 8601-veckonummer', () => {
  it.each([
    ['2026-12-16', 51, 2026],
    ['2026-12-14', 51, 2026],
    ['2026-12-28', 53, 2026],
    ['2027-01-01', 53, 2026],
    ['2027-01-03', 53, 2026],
    ['2027-01-04', 1, 2027],
    ['2020-12-31', 53, 2020],
    ['2021-01-03', 53, 2020],
    ['2021-01-04', 1, 2021],
    ['2024-12-30', 1, 2025],
    ['2025-12-29', 1, 2026],
    ['2026-01-01', 1, 2026],
    ['2023-01-01', 52, 2022],
    ['2023-01-02', 1, 2023],
  ])('%s är vecka %i år %i', (date, week, year) => {
    expect(isoWeek(date)).toEqual({ week, year });
  });

  it('veckan börjar på måndag och slutar på söndag', () => {
    expect(startOfISOWeek('2026-12-16')).toBe('2026-12-14');
    expect(endOfISOWeek('2026-12-16')).toBe('2026-12-20');
    expect(startOfISOWeek('2026-12-20')).toBe('2026-12-14');
    expect(startOfISOWeek('2027-01-01')).toBe('2026-12-28');
  });
});

describe('datum', () => {
  it('räknar dagar över månads- och årsskiften samt sommartid', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(eachDay('2026-03-28', '2026-03-31')).toEqual(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
  });

  it('hanterar månader med olika längd', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonth('2026-12-01')).toBe('2026-12-31');
  });

  it('validerar datumsträngar', () => {
    expect(isValidISODate('2026-12-16')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('16/12/2026')).toBe(false);
    expect(isValidISODate(20261216)).toBe(false);
  });

  it('formaterar på svenska', () => {
    expect(formatDayShort('2026-12-14')).toBe('Måndag 14/12');
    expect(formatDayShort('2026-12-16')).toBe('Onsdag 16/12');
    expect(formatDayLong('2026-12-16')).toBe('onsdag 16 december 2026');
    expect(formatDayLong('2026-01-04', false)).toBe('söndag 4 januari');
  });
});

describe('arbetstid i heltalsminuter', () => {
  it('formaterar timmar med decimalkomma', () => {
    expect(formatHours(480)).toBe('8 timmar');
    expect(formatHours(450)).toBe('7,5 timmar');
    expect(formatHours(435)).toBe('7,25 timmar');
    expect(formatHours(465)).toBe('7,75 timmar');
    expect(formatHours(60)).toBe('1 timme');
    expect(formatHours(0)).toBe('0 timmar');
    expect(formatHoursNumber(1410)).toBe('23,5');
    expect(formatHoursNumber(100)).toBe('1,67');
    expect(formatHoursNumber(123456)).toBe('2057,6');
    expect(formatHM(450)).toBe('7 h 30 min');
    expect(formatHM(45)).toBe('45 min');
  });

  it('summerar utan avrundningsfel', () => {
    // 0,1 h + 0,2 h ger avrundningsfel som flyttal men inte som minuter.
    const items = Array.from({ length: 100 }, () => ({ minutes: 6 }));
    expect(sumMinutes(items)).toBe(600);
    expect(formatHours(sumMinutes([{ minutes: 480 }, { minutes: 480 }, { minutes: 450 }]))).toBe('23,5 timmar');
  });

  it.each([
    ['8', 480],
    ['7,5', 450],
    ['7.25', 435],
    ['7:30', 450],
    ['7 h 30 min', 450],
    ['7h30', 450],
    ['45 min', 45],
    [',5', 30],
    ['0', 0],
    ['24', 1440],
  ])('tolkar "%s" som %i minuter', (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  it.each(['', 'abc', '7:75', '25', '-1', '1,2,3'])('avvisar "%s"', (input) => {
    expect(parseDuration(input)).toBeNull();
  });

  it('stegar i kvartar', () => {
    expect(stepMinutes(480, 1)).toBe(495);
    expect(stepMinutes(480, -1)).toBe(465);
    expect(stepMinutes(430, 1)).toBe(435);
    expect(stepMinutes(430, -1)).toBe(420);
    expect(stepMinutes(0, -1)).toBe(0);
    expect(stepMinutes(1440, 1)).toBe(1440);
  });
});
