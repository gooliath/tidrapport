import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as db from '../db/db';
import type { Entry, Project, Report, Settings } from '../db/types';
import { DEFAULT_SETTINGS, PROJECT_COLORS } from '../db/types';
import type { BackupFile } from '../lib/backup';
import { planMerge, type MergePlan } from '../lib/backup';
import { newId, nowISO } from '../lib/id';
import { isUnreported } from '../lib/report';
import { clampMinutes, type ISODate } from '../lib/time';

export interface EntryInput {
  date: ISODate;
  projectId?: string;
  projectName?: string;
  description: string;
  minutes: number;
  note: string;
  parkingOre?: number;
  externalId?: string;
}

export interface StoreState {
  ready: boolean;
  error: string | null;
  entries: Entry[];
  projects: Project[];
  reports: Report[];
  settings: Settings;
}

export interface StoreActions {
  addEntry(input: EntryInput): Promise<Entry>;
  addEntries(inputs: EntryInput[]): Promise<Entry[]>;
  updateEntry(id: string, input: EntryInput): Promise<Entry>;
  deleteEntry(id: string): Promise<Entry | undefined>;
  restoreEntry(entry: Entry): Promise<void>;
  saveProject(project: Partial<Project> & { name: string }): Promise<Project>;
  setProjectArchived(id: string, archived: boolean): Promise<void>;
  deleteProject(id: string): Promise<void>;
  markReported(args: { entryIds: string[]; from: ISODate; to: ISODate; title: string; projectIds: string[] }): Promise<Report>;
  undoReport(reportId: string): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  recordBackup(): Promise<void>;
  mergeBackup(backup: BackupFile): Promise<MergePlan['stats']>;
  replaceWithBackup(backup: BackupFile): Promise<void>;
  reload(): Promise<void>;
}

interface StoreValue extends StoreState {
  actions: StoreActions;
  projectById: Map<string, Project>;
}

const StoreContext = createContext<StoreValue | null>(null);

const normName = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('sv-SE');

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<StoreState>({
    ready: false,
    error: null,
    entries: [],
    projects: [],
    reports: [],
    settings: DEFAULT_SETTINGS,
  });
  // Synkront speglat tillstånd så att åtgärder i följd alltid ser föregående ändringar.
  const [latest] = useState(() => ({ current: state }));
  const setState = useCallback(
    (next: StoreState | ((s: StoreState) => StoreState)) => {
      latest.current = typeof next === 'function' ? next(latest.current) : next;
      setStateRaw(latest.current);
    },
    [latest],
  );

  const reload = useCallback(async () => {
    try {
      const data = await db.loadAll();
      let settings = data.settings;
      if (settings.installedAt === DEFAULT_SETTINGS.installedAt) {
        settings = { ...settings, installedAt: nowISO() };
        await db.saveSettings(settings);
      }
      setState({ ready: true, error: null, ...data, settings });
    } catch (err) {
      console.error(err);
      setState((s) => ({
        ...s,
        ready: true,
        error: 'Det gick inte att öppna den lokala databasen. Kontrollera att privat surfning är avstängt och starta om appen.',
      }));
    }
  }, [setState]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const actions = useMemo<StoreActions>(() => {
    const get = () => latest.current;

    async function ensureProject(input: EntryInput, now: string): Promise<Project> {
      const { projects } = get();
      if (input.projectId) {
        const p = projects.find((x) => x.id === input.projectId);
        if (p) {
          const updated = { ...p, lastUsedAt: now };
          await db.putProject(updated);
          return updated;
        }
      }
      const name = (input.projectName ?? '').trim().replace(/\s+/g, ' ');
      if (!name) throw new Error('Ange arbetsplats eller projekt.');
      const existing = projects.find((p) => normName(p.name) === normName(name));
      if (existing) {
        const updated = { ...existing, lastUsedAt: now };
        await db.putProject(updated);
        return updated;
      }
      const project: Project = {
        id: newId(),
        name,
        customer: '',
        address: '',
        notes: '',
        color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
        archived: false,
        createdAt: now,
        updatedAt: now,
        lastUsedAt: now,
      };
      await db.putProject(project);
      return project;
    }

    const upsertProjectState = (p: Project) =>
      setState((s) => ({
        ...s,
        projects: s.projects.some((x) => x.id === p.id) ? s.projects.map((x) => (x.id === p.id ? p : x)) : [...s.projects, p],
      }));

    function validate(input: EntryInput) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Välj ett giltigt datum.');
      if (!Number.isFinite(input.minutes) || input.minutes < 0) throw new Error('Ange en giltig arbetstid.');
    }

    async function addEntry(input: EntryInput): Promise<Entry> {
      validate(input);
      const now = nowISO();
      const project = await ensureProject(input, now);
      upsertProjectState(project);
      const entry: Entry = {
        id: newId(),
        date: input.date,
        projectId: project.id,
        description: input.description.trim(),
        minutes: clampMinutes(input.minutes),
        note: input.note.trim(),
        parkingOre: Math.max(0, Math.round(input.parkingOre ?? 0)),
        createdAt: now,
        updatedAt: now,
        reportId: null,
        reportedAt: null,
        changedAfterReport: false,
        ...(input.externalId ? { externalId: input.externalId } : {}),
      };
      await db.putEntry(entry);
      setState((s) => ({ ...s, entries: [...s.entries, entry] }));
      return entry;
    }

    return {
      addEntry,

      async addEntries(inputs) {
        const out: Entry[] = [];
        for (const input of inputs) out.push(await addEntry(input));
        return out;
      },

      async updateEntry(id, input) {
        validate(input);
        const current = get().entries.find((e) => e.id === id);
        if (!current) throw new Error('Registreringen finns inte längre.');
        const now = nowISO();
        const project = await ensureProject(input, now);
        upsertProjectState(project);
        const next: Entry = {
          ...current,
          date: input.date,
          projectId: project.id,
          description: input.description.trim(),
          minutes: clampMinutes(input.minutes),
          note: input.note.trim(),
          parkingOre: Math.max(0, Math.round(input.parkingOre ?? current.parkingOre ?? 0)),
          updatedAt: now,
        };
        const changed =
          next.date !== current.date ||
          next.projectId !== current.projectId ||
          next.description !== current.description ||
          next.minutes !== current.minutes ||
          next.note !== current.note ||
          next.parkingOre !== (current.parkingOre ?? 0);
        if (!changed) return current;
        if (current.reportId) next.changedAfterReport = true;
        await db.putEntry(next);
        setState((s) => ({ ...s, entries: s.entries.map((e) => (e.id === id ? next : e)) }));
        return next;
      },

      async deleteEntry(id) {
        const entry = get().entries.find((e) => e.id === id);
        if (!entry) return undefined;
        await db.deleteEntry(id);
        setState((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) }));
        return entry;
      },

      async restoreEntry(entry) {
        await db.putEntry(entry);
        setState((s) => ({ ...s, entries: s.entries.some((e) => e.id === entry.id) ? s.entries : [...s.entries, entry] }));
      },

      async saveProject(input) {
        const now = nowISO();
        const name = input.name.trim().replace(/\s+/g, ' ');
        if (!name) throw new Error('Projektnamn måste anges.');
        const { projects } = get();
        const clash = projects.find((p) => p.id !== input.id && normName(p.name) === normName(name));
        if (clash) throw new Error(`Det finns redan ett projekt som heter "${clash.name}".`);
        const existing = input.id ? projects.find((p) => p.id === input.id) : undefined;
        const project: Project = {
          id: existing?.id ?? newId(),
          name,
          customer: (input.customer ?? existing?.customer ?? '').trim(),
          address: (input.address ?? existing?.address ?? '').trim(),
          notes: (input.notes ?? existing?.notes ?? '').trim(),
          color: input.color ?? existing?.color ?? PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
          archived: input.archived ?? existing?.archived ?? false,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          lastUsedAt: existing?.lastUsedAt ?? null,
        };
        await db.putProject(project);
        upsertProjectState(project);
        return project;
      },

      async setProjectArchived(id, archived) {
        const p = get().projects.find((x) => x.id === id);
        if (!p) return;
        const next = { ...p, archived, updatedAt: nowISO() };
        await db.putProject(next);
        upsertProjectState(next);
      },

      async deleteProject(id) {
        await db.deleteProject(id);
        setState((s) => ({ ...s, projects: s.projects.filter((p) => p.id !== id) }));
      },

      async markReported({ entryIds, from, to, title, projectIds }) {
        const now = nowISO();
        const ids = new Set(entryIds);
        const targets = get().entries.filter((e) => ids.has(e.id) && isUnreported(e));
        if (targets.length === 0) throw new Error('Det finns inga ej rapporterade registreringar i urvalet.');
        const report: Report = {
          id: newId(),
          createdAt: now,
          from,
          to,
          title,
          projectIds,
          entryIds: targets.map((e) => e.id),
          totalMinutes: targets.reduce((a, e) => a + e.minutes, 0),
        };
        const updated = targets.map((e) => ({ ...e, reportId: report.id, reportedAt: now, changedAfterReport: false }));
        await db.saveReport(report, updated);
        const byId = new Map(updated.map((e) => [e.id, e]));
        setState((s) => ({
          ...s,
          reports: [...s.reports, report],
          entries: s.entries.map((e) => byId.get(e.id) ?? e),
        }));
        return report;
      },

      async undoReport(reportId) {
        const affected = get()
          .entries.filter((e) => e.reportId === reportId)
          .map((e) => ({ ...e, reportId: null, reportedAt: null, changedAfterReport: false }));
        await db.removeReport(reportId, affected);
        const byId = new Map(affected.map((e) => [e.id, e]));
        setState((s) => ({
          ...s,
          reports: s.reports.filter((r) => r.id !== reportId),
          entries: s.entries.map((e) => byId.get(e.id) ?? e),
        }));
      },

      async updateSettings(patch) {
        const next = { ...get().settings, ...patch };
        await db.saveSettings(next);
        setState((s) => ({ ...s, settings: next }));
      },

      async recordBackup() {
        const next = { ...get().settings, lastBackupAt: nowISO() };
        await db.saveSettings(next);
        setState((s) => ({ ...s, settings: next }));
      },

      async mergeBackup(backup) {
        const { entries, projects, reports } = get();
        const plan = planMerge({ entries, projects, reports }, backup.data);
        await db.mergeAll(plan);
        await reload();
        return plan.stats;
      },

      async replaceWithBackup(backup) {
        const settings: Settings = {
          ...backup.data.settings,
          onboardingDone: true,
          lastBackupAt: backup.data.settings.lastBackupAt ?? backup.exportedAt,
        };
        await db.replaceAll({ ...backup.data, settings });
        await reload();
      },

      reload,
    };
  }, [reload, setState, latest]);

  const projectById = useMemo(() => new Map(state.projects.map((p) => [p.id, p])), [state.projects]);
  const value = useMemo<StoreValue>(() => ({ ...state, actions, projectById }), [state, actions, projectById]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore måste användas inom StoreProvider');
  return ctx;
}
