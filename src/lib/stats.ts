import type { Entry, Project } from '../db/types';
import { isUnreported } from './report';
import { addDays, eachDay, isoWeekday, type ISODate } from './time';

export function minutesByDate(entries: Entry[]): Map<ISODate, number> {
  const map = new Map<ISODate, number>();
  for (const e of entries) map.set(e.date, (map.get(e.date) ?? 0) + e.minutes);
  return map;
}

export function sumInRange(entries: Entry[], from: ISODate, to: ISODate): number {
  let total = 0;
  for (const e of entries) if (e.date >= from && e.date <= to) total += e.minutes;
  return total;
}

export function unreportedMinutes(entries: Entry[]): number {
  let total = 0;
  for (const e of entries) if (isUnreported(e)) total += e.minutes;
  return total;
}

export function projectStats(entries: Entry[]): Map<string, { minutes: number; count: number; first: ISODate | null; last: ISODate | null }> {
  const map = new Map<string, { minutes: number; count: number; first: ISODate | null; last: ISODate | null }>();
  for (const e of entries) {
    const s = map.get(e.projectId) ?? { minutes: 0, count: 0, first: null, last: null };
    s.minutes += e.minutes;
    s.count += 1;
    if (!s.first || e.date < s.first) s.first = e.date;
    if (!s.last || e.date > s.last) s.last = e.date;
    map.set(e.projectId, s);
  }
  return map;
}

/** Aktiva projekt sorterade efter senast använda först. */
export function recentProjects(projects: Project[], limit = 6): Project[] {
  return projects
    .filter((p) => !p.archived)
    .sort((a, b) => (b.lastUsedAt ?? b.createdAt).localeCompare(a.lastUsedAt ?? a.createdAt))
    .slice(0, limit);
}

export function firstEntryDate(entries: Entry[]): ISODate | null {
  let first: ISODate | null = null;
  for (const e of entries) if (!first || e.date < first) first = e.date;
  return first;
}

/**
 * Passerade normala arbetsdagar utan registrering, räknat från första registreringen
 * (så att dagar innan appen började användas inte markeras).
 */
export function missingWorkdays(
  entries: Entry[],
  workdays: number[],
  from: ISODate,
  to: ISODate,
  today: ISODate,
): Set<ISODate> {
  const first = firstEntryDate(entries);
  const out = new Set<ISODate>();
  if (!first) return out;
  const start = from > first ? from : first;
  const end = to < addDays(today, -1) ? to : addDays(today, -1);
  if (start > end) return out;
  const has = minutesByDate(entries);
  const wd = new Set(workdays);
  for (const d of eachDay(start, end)) if (wd.has(isoWeekday(d)) && !has.has(d)) out.add(d);
  return out;
}

/** Senaste dag före angivet datum som har registreringar. */
export function previousEntryDay(entries: Entry[], before: ISODate): ISODate | null {
  let best: ISODate | null = null;
  for (const e of entries) if (e.date < before && (!best || e.date > best)) best = e.date;
  return best;
}

export function searchEntries(
  entries: Entry[],
  projects: Project[],
  query: string,
  filter: { projectId: string; from: ISODate | ''; to: ISODate | '' },
): Entry[] {
  const q = query.trim().toLocaleLowerCase('sv-SE');
  const byId = new Map(projects.map((p) => [p.id, p]));
  return entries
    .filter((e) => {
      if (filter.projectId && e.projectId !== filter.projectId) return false;
      if (filter.from && e.date < filter.from) return false;
      if (filter.to && e.date > filter.to) return false;
      if (!q) return true;
      const p = byId.get(e.projectId);
      const hay = [e.description, e.note, p?.name ?? '', p?.customer ?? '', p?.address ?? ''].join('\n').toLocaleLowerCase('sv-SE');
      return q.split(/\s+/).every((word) => hay.includes(word));
    })
    .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}
