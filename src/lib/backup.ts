import { DB_VERSION } from '../db/db';
import type { Entry, Project, Report, Settings } from '../db/types';
import { DEFAULT_SETTINGS, PROJECT_COLORS } from '../db/types';
import { MAX_ORE } from './money';
import { isValidISODate, MAX_MINUTES_PER_ENTRY } from './time';

/** Säkerhetskopians filformat. Höj och lägg till en uppgradering i upgradeBackup vid ändringar. */
export const BACKUP_FORMAT = 1;
export const BACKUP_APP_ID = 'tidrapport';

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  format: number;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  counts: { entries: number; projects: number; reports: number };
  data: {
    entries: Entry[];
    projects: Project[];
    reports: Report[];
    settings: Settings;
  };
}

export function createBackup(
  data: { entries: Entry[]; projects: Project[]; reports: Report[]; settings: Settings },
  appVersion: string,
  now: Date = new Date(),
): BackupFile {
  return {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT,
    schemaVersion: DB_VERSION,
    appVersion,
    exportedAt: now.toISOString(),
    counts: { entries: data.entries.length, projects: data.projects.length, reports: data.reports.length },
    data: {
      entries: data.entries,
      projects: data.projects,
      reports: data.reports,
      settings: data.settings,
    },
  };
}

export function backupFilename(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `tidrapport-sakerhetskopia-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`;
}

export function serializeBackup(b: BackupFile): string {
  return JSON.stringify(b, null, 2);
}

/* ---------- Validering ---------- */

export type ValidationResult = { ok: true; backup: BackupFile; warnings: string[] } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const isIsoDateTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** Uppgraderar äldre filformat till aktuellt. Format 1 är det första. */
function upgradeBackup(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

export function validateBackup(input: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, errors: ['Filen är inte en giltig JSON-fil.'] };
    }
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP_ID) {
    return { ok: false, errors: ['Filen är inte en säkerhetskopia från Tidrapport.'] };
  }
  const format = raw.format;
  if (typeof format !== 'number' || !Number.isInteger(format) || format < 1) {
    return { ok: false, errors: ['Säkerhetskopian saknar giltigt formatnummer.'] };
  }
  if (format > BACKUP_FORMAT) {
    return { ok: false, errors: ['Säkerhetskopian är skapad med en nyare version av appen. Uppdatera appen och försök igen.'] };
  }
  const upgraded = upgradeBackup(raw);
  const data = upgraded.data;
  if (!isObj(data) || !Array.isArray(data.entries) || !Array.isArray(data.projects)) {
    return { ok: false, errors: ['Säkerhetskopian saknar registreringar eller projekt.'] };
  }

  const now = new Date().toISOString();
  const projects: Project[] = [];
  const projectIds = new Set<string>();
  data.projects.forEach((p: unknown, i: number) => {
    if (!isObj(p) || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string' || !p.name.trim()) {
      errors.push(`Projekt nr ${i + 1} saknar id eller namn.`);
      return;
    }
    if (projectIds.has(p.id)) {
      warnings.push(`Projektet "${p.name}" förekommer flera gånger – endast det första används.`);
      return;
    }
    projectIds.add(p.id);
    projects.push({
      id: p.id,
      name: p.name.trim(),
      customer: str(p.customer),
      address: str(p.address),
      notes: str(p.notes),
      color: typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : PROJECT_COLORS[0],
      archived: p.archived === true,
      createdAt: isIsoDateTime(p.createdAt) ? p.createdAt : now,
      updatedAt: isIsoDateTime(p.updatedAt) ? p.updatedAt : now,
      lastUsedAt: isIsoDateTime(p.lastUsedAt) ? p.lastUsedAt : null,
    });
  });

  const entries: Entry[] = [];
  const entryIds = new Set<string>();
  data.entries.forEach((e: unknown, i: number) => {
    const n = i + 1;
    if (!isObj(e) || typeof e.id !== 'string' || !e.id) {
      errors.push(`Registrering nr ${n} saknar id.`);
      return;
    }
    if (!isValidISODate(e.date)) {
      errors.push(`Registrering nr ${n} har ett ogiltigt datum.`);
      return;
    }
    if (typeof e.minutes !== 'number' || !Number.isInteger(e.minutes) || e.minutes < 0 || e.minutes > MAX_MINUTES_PER_ENTRY) {
      errors.push(`Registrering nr ${n} (${e.date}) har en ogiltig arbetstid.`);
      return;
    }
    if (typeof e.projectId !== 'string' || !projectIds.has(e.projectId)) {
      errors.push(`Registrering nr ${n} (${e.date}) hänvisar till ett projekt som saknas.`);
      return;
    }
    if (entryIds.has(e.id)) {
      warnings.push(`Registrering ${e.date} förekommer flera gånger – endast den första används.`);
      return;
    }
    entryIds.add(e.id);
    const reportId = typeof e.reportId === 'string' && e.reportId ? e.reportId : null;
    entries.push({
      id: e.id,
      date: e.date,
      projectId: e.projectId,
      description: str(e.description),
      minutes: e.minutes,
      note: str(e.note),
      parkingOre:
        typeof e.parkingOre === 'number' && Number.isInteger(e.parkingOre) && e.parkingOre >= 0 && e.parkingOre <= MAX_ORE ? e.parkingOre : 0,
      createdAt: isIsoDateTime(e.createdAt) ? e.createdAt : now,
      updatedAt: isIsoDateTime(e.updatedAt) ? e.updatedAt : now,
      reportId,
      reportedAt: reportId && isIsoDateTime(e.reportedAt) ? e.reportedAt : null,
      changedAfterReport: reportId ? e.changedAfterReport === true : false,
      ...(typeof e.externalId === 'string' && e.externalId ? { externalId: e.externalId } : {}),
    });
  });

  const reports: Report[] = [];
  const reportsRaw = Array.isArray(data.reports) ? data.reports : [];
  reportsRaw.forEach((r: unknown, i: number) => {
    if (!isObj(r) || typeof r.id !== 'string' || !isValidISODate(r.from) || !isValidISODate(r.to)) {
      warnings.push(`Rapporteringsperiod nr ${i + 1} är ogiltig och hoppas över.`);
      return;
    }
    reports.push({
      id: r.id,
      createdAt: isIsoDateTime(r.createdAt) ? r.createdAt : now,
      from: r.from,
      to: r.to,
      title: str(r.title, 'Rapport'),
      projectIds: Array.isArray(r.projectIds) ? r.projectIds.filter((x): x is string => typeof x === 'string') : [],
      entryIds: Array.isArray(r.entryIds) ? r.entryIds.filter((x): x is string => typeof x === 'string') : [],
      totalMinutes: typeof r.totalMinutes === 'number' && r.totalMinutes >= 0 ? Math.round(r.totalMinutes) : 0,
    });
  });

  const s = isObj(data.settings) ? data.settings : {};
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    userName: str(s.userName),
    companyName: str(s.companyName),
    defaultMinutes:
      typeof s.defaultMinutes === 'number' && Number.isInteger(s.defaultMinutes) && s.defaultMinutes > 0 && s.defaultMinutes <= MAX_MINUTES_PER_ENTRY
        ? s.defaultMinutes
        : DEFAULT_SETTINGS.defaultMinutes,
    workdays: Array.isArray(s.workdays) ? s.workdays.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7) : DEFAULT_SETTINGS.workdays,
    theme: s.theme === 'light' || s.theme === 'dark' || s.theme === 'auto' ? s.theme : 'auto',
    exportIncludeNotes: s.exportIncludeNotes === true,
    exportIncludeName: s.exportIncludeName !== false,
    exportIncludeCustomer: s.exportIncludeCustomer === true,
    backupReminderDays: typeof s.backupReminderDays === 'number' && s.backupReminderDays >= 0 ? s.backupReminderDays : DEFAULT_SETTINGS.backupReminderDays,
    lastBackupAt: isIsoDateTime(s.lastBackupAt) ? s.lastBackupAt : null,
    onboardingDone: true,
    installedAt: isIsoDateTime(s.installedAt) ? s.installedAt : now,
  };

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    warnings,
    backup: {
      app: BACKUP_APP_ID,
      format: BACKUP_FORMAT,
      schemaVersion: typeof upgraded.schemaVersion === 'number' ? upgraded.schemaVersion : DB_VERSION,
      appVersion: str(upgraded.appVersion, 'okänd'),
      exportedAt: isIsoDateTime(upgraded.exportedAt) ? upgraded.exportedAt : now,
      counts: { entries: entries.length, projects: projects.length, reports: reports.length },
      data: { entries, projects, reports, settings },
    },
  };
}

/* ---------- Sammanslagning med skydd mot dubbletter ---------- */

export interface MergePlan {
  entries: Entry[];
  projects: Project[];
  reports: Report[];
  stats: {
    newEntries: number;
    updatedEntries: number;
    duplicateEntries: number;
    newProjects: number;
    matchedProjects: number;
    newReports: number;
  };
}

const norm = (s: string) => s.trim().toLocaleLowerCase('sv-SE').replace(/\s+/g, ' ');
const entryFingerprint = (e: Pick<Entry, 'date' | 'projectId' | 'description' | 'minutes'>) =>
  `${e.date}|${e.projectId}|${norm(e.description)}|${e.minutes}`;

export function planMerge(
  current: { entries: Entry[]; projects: Project[]; reports: Report[] },
  incoming: BackupFile['data'],
): MergePlan {
  const stats = { newEntries: 0, updatedEntries: 0, duplicateEntries: 0, newProjects: 0, matchedProjects: 0, newReports: 0 };
  const projectsOut: Project[] = [];
  const idMap = new Map<string, string>();
  const curProjById = new Map(current.projects.map((p) => [p.id, p]));
  const curProjByName = new Map(current.projects.map((p) => [norm(p.name), p]));

  for (const p of incoming.projects) {
    const sameId = curProjById.get(p.id);
    if (sameId) {
      idMap.set(p.id, p.id);
      stats.matchedProjects++;
      if (p.updatedAt > sameId.updatedAt) projectsOut.push(p);
      continue;
    }
    const sameName = curProjByName.get(norm(p.name));
    if (sameName) {
      idMap.set(p.id, sameName.id);
      stats.matchedProjects++;
      continue;
    }
    idMap.set(p.id, p.id);
    projectsOut.push(p);
    curProjByName.set(norm(p.name), p);
    stats.newProjects++;
  }

  const curEntryById = new Map(current.entries.map((e) => [e.id, e]));
  const fingerprints = new Set(current.entries.map(entryFingerprint));
  const entriesOut: Entry[] = [];
  for (const raw of incoming.entries) {
    const e = { ...raw, projectId: idMap.get(raw.projectId) ?? raw.projectId };
    const existing = curEntryById.get(e.id);
    if (existing) {
      if (e.updatedAt > existing.updatedAt) {
        entriesOut.push(e);
        stats.updatedEntries++;
      } else {
        stats.duplicateEntries++;
      }
      continue;
    }
    const fp = entryFingerprint(e);
    if (fingerprints.has(fp)) {
      stats.duplicateEntries++;
      continue;
    }
    fingerprints.add(fp);
    entriesOut.push(e);
    stats.newEntries++;
  }

  const curReportIds = new Set(current.reports.map((r) => r.id));
  const reportsOut: Report[] = [];
  for (const r of incoming.reports) {
    if (curReportIds.has(r.id)) continue;
    reportsOut.push({ ...r, projectIds: r.projectIds.map((id) => idMap.get(id) ?? id) });
    stats.newReports++;
  }

  return { entries: entriesOut, projects: projectsOut, reports: reportsOut, stats };
}
