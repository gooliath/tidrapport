import {
  addDays, addMonths, capitalize, endOfISOWeek, endOfMonth, formatDayLong, formatDayMonth, formatMonthYear,
  isoWeek, parseISODate, startOfISOWeek, startOfMonth, todayISO, type ISODate,
} from './time';

export type RangePreset = 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth' | 'custom' | 'all';

export interface DateRange {
  from: ISODate;
  to: ISODate;
}

export const PRESET_LABELS: Record<RangePreset, string> = {
  today: 'Idag',
  yesterday: 'Igår',
  thisWeek: 'Denna vecka',
  lastWeek: 'Förra veckan',
  thisMonth: 'Denna månad',
  lastMonth: 'Förra månaden',
  custom: 'Valfritt intervall',
  all: 'All tid',
};

export function presetRange(preset: Exclude<RangePreset, 'custom' | 'all'>, today: ISODate = todayISO()): DateRange {
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case 'thisWeek':
      return { from: startOfISOWeek(today), to: endOfISOWeek(today) };
    case 'lastWeek': {
      const d = addDays(startOfISOWeek(today), -7);
      return { from: d, to: endOfISOWeek(d) };
    }
    case 'thisMonth':
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case 'lastMonth': {
      const d = addMonths(startOfMonth(today), -1);
      return { from: d, to: endOfMonth(d) };
    }
  }
}

/** Rubrik för en period: "VECKA 51, 2026", "DECEMBER 2026", "ONSDAG 16 DECEMBER 2026" eller "1/12–16/12 2026". */
export function rangeTitle(range: DateRange): string {
  const { from, to } = range;
  if (from === to) return formatDayLong(from).toUpperCase();
  if (from === startOfISOWeek(from) && to === endOfISOWeek(from)) {
    const w = isoWeek(from);
    return `VECKA ${w.week}, ${w.year}`;
  }
  if (from === startOfMonth(from) && to === endOfMonth(from)) return formatMonthYear(from).toUpperCase();
  const fy = parseISODate(from).getFullYear();
  const ty = parseISODate(to).getFullYear();
  if (fy === ty) return `${formatDayMonth(from)}–${formatDayMonth(to)} ${ty}`;
  return `${formatDayMonth(from)} ${fy}–${formatDayMonth(to)} ${ty}`;
}

export function rangeLabel(range: DateRange): string {
  return capitalize(rangeTitle(range).toLowerCase());
}
