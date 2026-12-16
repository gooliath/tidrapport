import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Entry, MetaRecord, Project, Report, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';

export const DB_NAME = 'tidrapport';
/**
 * Databasens schemaversion. Höj vid strukturändringar och lägg till ett nytt steg i
 * MIGRATIONS. Steg får aldrig radera befintliga stores eller poster – bara lägga till
 * och omvandla, så att en appuppdatering aldrig kan förstöra sparade tidrapporter.
 */
export const DB_VERSION = 1;

export interface TidrapportDB extends DBSchema {
  entries: { key: string; value: Entry; indexes: { byDate: string; byProject: string } };
  projects: { key: string; value: Project; indexes: { byName: string } };
  reports: { key: string; value: Report; indexes: { byCreated: string } };
  meta: { key: string; value: MetaRecord };
}

type Migration = (db: IDBPDatabase<TidrapportDB>) => void;

const MIGRATIONS: Record<number, Migration> = {
  1: (db) => {
    const entries = db.createObjectStore('entries', { keyPath: 'id' });
    entries.createIndex('byDate', 'date');
    entries.createIndex('byProject', 'projectId');
    const projects = db.createObjectStore('projects', { keyPath: 'id' });
    projects.createIndex('byName', 'name');
    const reports = db.createObjectStore('reports', { keyPath: 'id' });
    reports.createIndex('byCreated', 'createdAt');
    db.createObjectStore('meta', { keyPath: 'key' });
  },
};

let dbPromise: Promise<IDBPDatabase<TidrapportDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<TidrapportDB>> {
  if (!dbPromise) {
    dbPromise = openDB<TidrapportDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        for (let v = oldVersion + 1; v <= DB_VERSION; v++) MIGRATIONS[v]?.(db);
      },
      blocking() {
        // En nyare version av appen vill uppgradera databasen: stäng så att den kan göra det.
        void dbPromise?.then((db) => db.close());
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

/** Endast för tester: stäng och glöm anslutningen. */
export async function closeDB(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    db?.close();
    dbPromise = null;
  }
}

/* ---------- Läsning ---------- */

export interface AllData {
  entries: Entry[];
  projects: Project[];
  reports: Report[];
  settings: Settings;
}

export async function loadAll(): Promise<AllData> {
  const db = await getDB();
  const tx = db.transaction(['entries', 'projects', 'reports', 'meta'], 'readonly');
  const [entries, projects, reports, settingsRec] = await Promise.all([
    tx.objectStore('entries').getAll(),
    tx.objectStore('projects').getAll(),
    tx.objectStore('reports').getAll(),
    tx.objectStore('meta').get('settings'),
    tx.done,
  ]);
  const settings: Settings = { ...DEFAULT_SETTINGS, ...((settingsRec?.value as Partial<Settings>) ?? {}) };
  // Registreringar från tidigare versioner saknar fält som lagts till senare.
  return { entries: entries.map(normalizeEntry), projects, reports, settings };
}

export function normalizeEntry(e: Entry): Entry {
  return typeof e.parkingOre === 'number' ? e : { ...e, parkingOre: 0 };
}

/* ---------- Skrivning ---------- */

export async function putEntry(entry: Entry): Promise<void> {
  const db = await getDB();
  await db.put('entries', entry);
}

export async function putEntries(entries: Entry[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('entries', 'readwrite');
  await Promise.all([...entries.map((e) => tx.store.put(e)), tx.done]);
}

export async function deleteEntry(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('entries', id);
}

export async function putProject(project: Project): Promise<void> {
  const db = await getDB();
  await db.put('projects', project);
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['projects', 'entries'], 'readwrite');
  const used = await tx.objectStore('entries').index('byProject').count(id);
  if (used > 0) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error('Projektet har registreringar och kan inte raderas. Arkivera det i stället.');
  }
  await tx.objectStore('projects').delete(id);
  await tx.done;
}

/** Sparar en rapporteringsperiod och markerar dess registreringar i samma transaktion. */
export async function saveReport(report: Report, entries: Entry[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['reports', 'entries'], 'readwrite');
  await Promise.all([
    tx.objectStore('reports').put(report),
    ...entries.map((e) => tx.objectStore('entries').put(e)),
    tx.done,
  ]);
}

/** Tar bort en rapporteringsperiod och återställer registreringarna till ej rapporterade. */
export async function removeReport(reportId: string, entries: Entry[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['reports', 'entries'], 'readwrite');
  await Promise.all([
    tx.objectStore('reports').delete(reportId),
    ...entries.map((e) => tx.objectStore('entries').put(e)),
    tx.done,
  ]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: 'settings', value: settings });
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  const rec = await db.get('meta', key);
  return rec?.value as T | undefined;
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key, value });
}

export async function deleteMeta(key: string): Promise<void> {
  const db = await getDB();
  await db.delete('meta', key);
}

/** Ersätter allt innehåll (vid återställning) i en enda transaktion – allt eller inget. */
export async function replaceAll(data: Omit<AllData, 'settings'> & { settings: Settings }): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['entries', 'projects', 'reports', 'meta'], 'readwrite');
  const entries = tx.objectStore('entries');
  const projects = tx.objectStore('projects');
  const reports = tx.objectStore('reports');
  await Promise.all([entries.clear(), projects.clear(), reports.clear()]);
  await Promise.all([
    ...data.projects.map((p) => projects.put(p)),
    ...data.entries.map((e) => entries.put(e)),
    ...data.reports.map((r) => reports.put(r)),
    tx.objectStore('meta').put({ key: 'settings', value: data.settings }),
  ]);
  await tx.done;
}

/** Lägger till/uppdaterar poster (vid sammanslagning) i en enda transaktion. */
export async function mergeAll(data: { entries: Entry[]; projects: Project[]; reports: Report[] }): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['entries', 'projects', 'reports'], 'readwrite');
  await Promise.all([
    ...data.projects.map((p) => tx.objectStore('projects').put(p)),
    ...data.entries.map((e) => tx.objectStore('entries').put(e)),
    ...data.reports.map((r) => tx.objectStore('reports').put(r)),
    tx.done,
  ]);
}
