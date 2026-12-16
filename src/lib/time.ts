/**
 * Datum- och tidsfunktioner. Datum hanteras som lokala ISO-strängar (ÅÅÅÅ-MM-DD)
 * och arbetstid som heltalsminuter för att undvika avrundningsfel.
 */

export type ISODate = string;

export const WEEKDAYS = ['måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag', 'söndag'] as const;
export const WEEKDAYS_SHORT = ['mån', 'tis', 'ons', 'tor', 'fre', 'lör', 'sön'] as const;
export const MONTHS = [
  'januari', 'februari', 'mars', 'april', 'maj', 'juni',
  'juli', 'augusti', 'september', 'oktober', 'november', 'december',
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function isValidISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseISODate(s);
  return toISODate(d) === s;
}

/** Tolkar ÅÅÅÅ-MM-DD som lokal tid klockan 12 (skyddar mot sommartidsövergångar). */
export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function addMonths(iso: ISODate, months: number): ISODate {
  const d = parseISODate(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISODate(d);
}

/** 1 = måndag … 7 = söndag (ISO 8601). */
export function isoWeekday(iso: ISODate): number {
  const js = parseISODate(iso).getDay();
  return js === 0 ? 7 : js;
}

/** ISO 8601-vecka: veckan börjar på måndag, vecka 1 innehåller årets första torsdag. */
export function isoWeek(iso: ISODate): { week: number; year: number } {
  const d = parseISODate(iso);
  const day = isoWeekday(iso);
  d.setDate(d.getDate() + 4 - day); // torsdagen i samma vecka
  const year = d.getFullYear();
  const jan1 = new Date(year, 0, 1, 12);
  const week = Math.floor(Math.round((d.getTime() - jan1.getTime()) / 86_400_000) / 7) + 1;
  return { week, year };
}

export function startOfISOWeek(iso: ISODate): ISODate {
  return addDays(iso, 1 - isoWeekday(iso));
}

export function endOfISOWeek(iso: ISODate): ISODate {
  return addDays(iso, 7 - isoWeekday(iso));
}

export function startOfMonth(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso: ISODate): ISODate {
  const d = parseISODate(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
}

export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function inRange(iso: ISODate, from: ISODate, to: ISODate): boolean {
  return iso >= from && iso <= to;
}

/** "Måndag 14/12" */
export function formatDayShort(iso: ISODate): string {
  const d = parseISODate(iso);
  return `${capitalize(WEEKDAYS[isoWeekday(iso) - 1])} ${d.getDate()}/${d.getMonth() + 1}`;
}

/** "onsdag 16 december 2026" */
export function formatDayLong(iso: ISODate, withYear = true): string {
  const d = parseISODate(iso);
  const base = `${WEEKDAYS[isoWeekday(iso) - 1]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return withYear ? `${base} ${d.getFullYear()}` : base;
}

/** "16 dec 2026" */
export function formatDateCompact(iso: ISODate, withYear = true): string {
  const d = parseISODate(iso);
  const m = MONTHS[d.getMonth()].slice(0, 3);
  return withYear ? `${d.getDate()} ${m} ${d.getFullYear()}` : `${d.getDate()} ${m}`;
}

/** "2026-12-16" → "16/12" */
export function formatDayMonth(iso: ISODate): string {
  const d = parseISODate(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

export function formatMonthYear(iso: ISODate): string {
  const d = parseISODate(iso);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/* ---------- Arbetstid ---------- */

export const STEP_MINUTES = 15;
export const MAX_MINUTES_PER_ENTRY = 24 * 60;

/** Svenskt decimaltal utan onödiga decimaler: 450 → "7,5", 435 → "7,25", 20 → "0,33". */
export function formatHoursNumber(minutes: number): string {
  const hours = minutes / 60;
  const rounded = Math.round(hours * 100) / 100;
  return rounded.toLocaleString('sv-SE', { minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: false })
    .replace('.', ',')
    .replace('−', '-');
}

/** "8 timmar", "1 timme", "7,5 timmar". */
export function formatHours(minutes: number): string {
  const n = formatHoursNumber(minutes);
  return `${n} ${minutes === 60 ? 'timme' : 'timmar'}`;
}

/** "7,5 h" */
export function formatHoursShort(minutes: number): string {
  return `${formatHoursNumber(minutes)} h`;
}

/** "7 h 30 min" */
export function formatHM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/**
 * Tolkar manuellt angiven tid. Accepterar t.ex. "8", "7,5", "7.25", "7:30", "7 h 30 min", "45 min".
 * Returnerar heltalsminuter eller null om värdet inte kan tolkas.
 */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return null;
  let minutes: number | null = null;
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{1,2}):(\d{1,2})$/))) {
    const mm = Number(m[2]);
    if (mm >= 60) return null;
    minutes = Number(m[1]) * 60 + mm;
  } else if ((m = s.match(/^(\d{1,2})\s*(?:h|tim|timmar|timme|t)\s*(\d{1,2})\s*(?:m|min|minuter)?$/))) {
    const mm = Number(m[2]);
    if (mm >= 60) return null;
    minutes = Number(m[1]) * 60 + mm;
  } else if ((m = s.match(/^(\d{1,4})\s*(?:m|min|minuter)$/))) {
    minutes = Number(m[1]);
  } else if ((m = s.match(/^(\d{0,2}(?:[.,]\d+)?)\s*(?:h|tim|timmar|timme|t)?$/))) {
    if (m[1] === '' || m[1] === '.' || m[1] === ',') return null;
    minutes = Math.round(Number(m[1].replace(',', '.')) * 60);
  }
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0 || minutes > MAX_MINUTES_PER_ENTRY) return null;
  return minutes;
}

export function clampMinutes(minutes: number): number {
  return Math.min(MAX_MINUTES_PER_ENTRY, Math.max(0, Math.round(minutes)));
}

/** Stegar till närmaste kvart i angiven riktning (7:10 + → 7:15, 7:10 − → 7:00). */
export function stepMinutes(minutes: number, direction: 1 | -1): number {
  const rem = minutes % STEP_MINUTES;
  let next: number;
  if (rem === 0) next = minutes + direction * STEP_MINUTES;
  else next = direction === 1 ? minutes - rem + STEP_MINUTES : minutes - rem;
  return clampMinutes(next);
}

export function sumMinutes(items: { minutes: number }[]): number {
  return items.reduce((acc, e) => acc + e.minutes, 0);
}
