import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../../src/db/db';
import { DEFAULT_SETTINGS } from '../../src/db/types';
import { entry, project } from './fixtures';

async function wipe() {
  await db.closeDB();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(db.DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

describe('IndexedDB-lagring', () => {
  beforeEach(wipe);

  it('data finns kvar efter att databasen stängts och öppnats igen (omstart)', async () => {
    const p = project('Villa');
    await db.putProject(p);
    await db.putEntry(entry('2026-12-16', p, 'Väggar', 480));
    await db.saveSettings({ ...DEFAULT_SETTINGS, userName: 'Patrik' });
    await db.closeDB();
    const data = await db.loadAll();
    expect(data.entries).toHaveLength(1);
    expect(data.entries[0].minutes).toBe(480);
    expect(data.projects[0].name).toBe('Villa');
    expect(data.settings.userName).toBe('Patrik');
  });

  it('befintlig databas behålls när appen (en ny version) öppnar den', async () => {
    // Simulera en databas som skapats av en tidigare installation.
    const p = project('Villa');
    const e = entry('2026-12-16', p, 'Väggar', 480);
    const old = await openDB(db.DB_NAME, db.DB_VERSION, {
      upgrade(d) {
        const entries = d.createObjectStore('entries', { keyPath: 'id' });
        entries.createIndex('byDate', 'date');
        entries.createIndex('byProject', 'projectId');
        d.createObjectStore('projects', { keyPath: 'id' }).createIndex('byName', 'name');
        d.createObjectStore('reports', { keyPath: 'id' }).createIndex('byCreated', 'createdAt');
        d.createObjectStore('meta', { keyPath: 'key' });
      },
    });
    await old.put('projects', p);
    await old.put('entries', e);
    old.close();
    const data = await db.loadAll();
    expect(data.entries).toEqual([e]);
  });

  it('registreringar sparade innan parkering fanns får 0 kr', async () => {
    const p = project('Villa');
    const { parkingOre: _omit, ...old } = entry('2026-12-16', p, 'Väggar', 480);
    void _omit;
    await db.putProject(p);
    await db.putEntry(old as never);
    await db.closeDB();
    const data = await db.loadAll();
    expect(data.entries[0].parkingOre).toBe(0);
    expect(data.entries[0].minutes).toBe(480);
  });

  it('nya inställningsfält får standardvärden utan att gamla försvinner', async () => {
    const legacy = { userName: 'Patrik', defaultMinutes: 450 };
    await db.setMeta('settings', legacy);
    await db.closeDB();
    const { settings } = await db.loadAll();
    expect(settings.userName).toBe('Patrik');
    expect(settings.defaultMinutes).toBe(450);
    expect(settings.workdays).toEqual([1, 2, 3, 4, 5]);
  });

  it('projekt med registreringar kan inte raderas', async () => {
    const p = project('Villa');
    await db.putProject(p);
    await db.putEntry(entry('2026-12-16', p, 'Väggar', 480));
    await expect(db.deleteProject(p.id)).rejects.toThrow(/Arkivera/);
    expect((await db.loadAll()).projects).toHaveLength(1);
  });

  it('rapportering sparas atomiskt och kan ångras', async () => {
    const p = project('Villa');
    const e = entry('2026-12-16', p, 'Väggar', 480);
    await db.putProject(p);
    await db.putEntry(e);
    const report = { id: 'r1', createdAt: 'x', from: '2026-12-14', to: '2026-12-20', title: 'T', projectIds: [], entryIds: [e.id], totalMinutes: 480 };
    await db.saveReport(report, [{ ...e, reportId: 'r1', reportedAt: 'x' }]);
    let data = await db.loadAll();
    expect(data.reports).toHaveLength(1);
    expect(data.entries[0].reportId).toBe('r1');
    await db.removeReport('r1', [{ ...e, reportId: null, reportedAt: null }]);
    data = await db.loadAll();
    expect(data.reports).toHaveLength(0);
    expect(data.entries[0].reportId).toBeNull();
  });

  it('återställning ersätter allt i en transaktion', async () => {
    const a = project('A');
    await db.putProject(a);
    await db.putEntry(entry('2026-12-01', a, 'gammal', 60));
    const b = project('B');
    await db.replaceAll({ entries: [entry('2026-12-02', b, 'ny', 120)], projects: [b], reports: [], settings: { ...DEFAULT_SETTINGS, userName: 'X' } });
    const data = await db.loadAll();
    expect(data.projects.map((p) => p.name)).toEqual(['B']);
    expect(data.entries.map((e) => e.description)).toEqual(['ny']);
    expect(data.settings.userName).toBe('X');
  });

  it('utkast sparas och tas bort', async () => {
    await db.setMeta('draft:quick', { description: 'Halvskriven text' });
    await db.closeDB();
    expect(await db.getMeta('draft:quick')).toEqual({ description: 'Halvskriven text' });
    await db.deleteMeta('draft:quick');
    expect(await db.getMeta('draft:quick')).toBeUndefined();
  });
});
