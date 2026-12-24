import { addDays, isoWeekday, type ISODate } from './time';

/** Påskdagen enligt den gregorianska kalendern (Meeus/Jones/Butcher). */
export function easterSunday(year: number): ISODate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Första lördagen från och med angivet datum. */
function saturdayFrom(iso: ISODate): ISODate {
  return addDays(iso, (6 - isoWeekday(iso) + 7) % 7);
}

/**
 * Svenska helgdagar ("röda dagar") samt midsommarafton, julafton och nyårsafton,
 * som semesterlagen likställer med söndag. Nyckel = datum, värde = namn.
 */
export function swedishHolidays(year: number): Map<ISODate, string> {
  const easter = easterSunday(year);
  const midsummer = saturdayFrom(`${year}-06-20`);
  return new Map<ISODate, string>([
    [`${year}-01-01`, 'Nyårsdagen'],
    [`${year}-01-06`, 'Trettondedag jul'],
    [addDays(easter, -2), 'Långfredagen'],
    [easter, 'Påskdagen'],
    [addDays(easter, 1), 'Annandag påsk'],
    [`${year}-05-01`, 'Första maj'],
    [addDays(easter, 39), 'Kristi himmelsfärdsdag'],
    [addDays(easter, 49), 'Pingstdagen'],
    [`${year}-06-06`, 'Sveriges nationaldag'],
    [addDays(midsummer, -1), 'Midsommarafton'],
    [midsummer, 'Midsommardagen'],
    [saturdayFrom(`${year}-10-31`), 'Alla helgons dag'],
    [`${year}-12-24`, 'Julafton'],
    [`${year}-12-25`, 'Juldagen'],
    [`${year}-12-26`, 'Annandag jul'],
    [`${year}-12-31`, 'Nyårsafton'],
  ]);
}

export function isSwedishHoliday(iso: ISODate): boolean {
  return swedishHolidays(Number(iso.slice(0, 4))).has(iso);
}

/** Sant om dagen är en av de valda arbetsdagarna och inte en röd dag. */
export function isReminderDay(iso: ISODate, workdays: number[]): boolean {
  return workdays.includes(isoWeekday(iso)) && !isSwedishHoliday(iso);
}
