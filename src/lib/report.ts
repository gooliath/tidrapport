import type { Entry, Project } from '../db/types';
import { rangeTitle, type DateRange } from './ranges';
import { formatKr } from './money';
import { formatDayShort, formatHours, sumMinutes, type ISODate } from './time';

export interface ReportOptions {
  includeNotes: boolean;
  includeCustomer: boolean;
  /** Namnrad överst, t.ex. "Patrik Gustavsson · Gustavssons Bygg AB". Tom sträng = ingen rad. */
  nameLine: string;
}

export interface ReportEntry {
  entry: Entry;
  project: Project | undefined;
  projectName: string;
}

export interface ReportDay {
  date: ISODate;
  items: ReportEntry[];
  minutes: number;
}

export interface ProjectTotal {
  projectId: string;
  name: string;
  minutes: number;
}

export interface ReportModel {
  title: string;
  heading: string;
  range: DateRange;
  nameLine: string;
  projectLine: string;
  days: ReportDay[];
  projectTotals: ProjectTotal[];
  totalMinutes: number;
  /** Summa parkeringskostnader i ören. */
  totalParkingOre: number;
  entryCount: number;
}

export interface ReportFilter {
  range: DateRange;
  projectIds: string[];
  onlyUnreported: boolean;
}

export function filterEntries(entries: Entry[], filter: ReportFilter): Entry[] {
  const projectSet = new Set(filter.projectIds);
  return entries.filter(
    (e) =>
      e.date >= filter.range.from &&
      e.date <= filter.range.to &&
      (projectSet.size === 0 || projectSet.has(e.projectId)) &&
      (!filter.onlyUnreported || isUnreported(e)),
  );
}

/** Ej rapporterad = aldrig markerad, eller ändrad efter att den markerades. */
export function isUnreported(e: Entry): boolean {
  return e.reportId === null || e.changedAfterReport;
}

export function sortEntries(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));
}

export function buildReportModel(
  entries: Entry[],
  projects: Project[],
  filter: ReportFilter,
  options: ReportOptions,
): ReportModel {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const selected = sortEntries(filterEntries(entries, filter));
  const days: ReportDay[] = [];
  for (const entry of selected) {
    const project = byId.get(entry.projectId);
    const item: ReportEntry = { entry, project, projectName: project?.name ?? 'Okänt projekt' };
    const last = days[days.length - 1];
    if (last && last.date === entry.date) {
      last.items.push(item);
      last.minutes += entry.minutes;
    } else {
      days.push({ date: entry.date, items: [item], minutes: entry.minutes });
    }
  }
  const totals = new Map<string, ProjectTotal>();
  for (const e of selected) {
    const t = totals.get(e.projectId) ?? { projectId: e.projectId, name: byId.get(e.projectId)?.name ?? 'Okänt projekt', minutes: 0 };
    t.minutes += e.minutes;
    totals.set(e.projectId, t);
  }
  const heading = rangeTitle(filter.range);
  const projectNames = filter.projectIds.map((id) => byId.get(id)?.name).filter((n): n is string => !!n);
  return {
    title: `TIDRAPPORT – ${heading}`,
    heading,
    range: filter.range,
    nameLine: options.nameLine.trim(),
    projectLine: projectNames.length ? `Projekt: ${projectNames.join(', ')}` : '',
    days,
    projectTotals: [...totals.values()].sort((a, b) => b.minutes - a.minutes),
    totalMinutes: sumMinutes(selected),
    totalParkingOre: selected.reduce((a, e) => a + (e.parkingOre ?? 0), 0),
    entryCount: selected.length,
  };
}

export function renderReportText(model: ReportModel, options: ReportOptions): string {
  const lines: string[] = [model.title];
  if (model.nameLine) lines.push(model.nameLine);
  if (model.projectLine) lines.push(model.projectLine);
  lines.push('');

  if (model.days.length === 0) {
    lines.push('Inga registreringar under perioden.', '');
  }

  for (const day of model.days) {
    lines.push(formatDayShort(day.date));
    day.items.forEach((item, i) => {
      if (i > 0) lines.push('');
      lines.push(item.projectName);
      if (options.includeCustomer && item.project?.customer) lines.push(`Kund: ${item.project.customer}`);
      if (item.entry.description.trim()) lines.push(item.entry.description.trim());
      if (options.includeNotes && item.entry.note.trim()) lines.push(`Anteckning: ${item.entry.note.trim()}`);
      lines.push(formatHours(item.entry.minutes));
      if (item.entry.parkingOre > 0) lines.push(`Parkering: ${formatKr(item.entry.parkingOre)}`);
    });
    if (day.items.length > 1) lines.push(`Summa ${formatDayShort(day.date).toLowerCase()}: ${formatHours(day.minutes)}`);
    lines.push('');
  }

  if (model.projectTotals.length > 1) {
    lines.push('Per projekt:');
    for (const t of model.projectTotals) lines.push(`${t.name}: ${formatHours(t.minutes)}`);
    lines.push('');
  }

  lines.push(`Totalt: ${formatHours(model.totalMinutes)}`);
  if (model.totalParkingOre > 0) lines.push(`Parkering totalt: ${formatKr(model.totalParkingOre)}`);
  return lines.join('\n');
}

export function reportFileBase(model: ReportModel): string {
  const r = model.range;
  return r.from === r.to ? `tidrapport-${r.from}` : `tidrapport-${r.from}_${r.to}`;
}
