import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../../src/db/db';
import { isUnreported } from '../../src/lib/report';
import { StoreProvider, useStore } from '../../src/state/store';

const wrapper = ({ children }: { children: ReactNode }) => <StoreProvider>{children}</StoreProvider>;

async function setup() {
  const hook = renderHook(() => useStore(), { wrapper });
  await waitFor(() => expect(hook.result.current.ready).toBe(true));
  return hook;
}

beforeEach(async () => {
  await db.closeDB();
  await new Promise<void>((r) => {
    const req = indexedDB.deleteDatabase(db.DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => r();
  });
});

describe('registrering och redigering', () => {
  it('skapar projekt automatiskt och återanvänder det oavsett skiftläge', async () => {
    const { result } = await setup();
    await act(async () => {
      await result.current.actions.addEntry({ date: '2026-12-16', projectName: 'Villa Andersson', description: 'Väggar', minutes: 240, note: '' });
      await result.current.actions.addEntry({ date: '2026-12-16', projectName: '  villa andersson ', description: 'Tak', minutes: 240, note: '' });
      await result.current.actions.addEntry({ date: '2026-12-16', projectName: 'Eriksson', description: 'Kök', minutes: 15, note: '' });
    });
    expect(result.current.projects).toHaveLength(2);
    expect(result.current.entries).toHaveLength(3);
    expect(result.current.entries.reduce((a, e) => a + e.minutes, 0)).toBe(495);
    // Sparas i IndexedDB
    await db.closeDB();
    expect((await db.loadAll()).entries).toHaveLength(3);
  });

  it('flera registreringar i följd skapar inte dubblettprojekt', async () => {
    const { result } = await setup();
    await act(async () => {
      await result.current.actions.addEntries([
        { date: '2026-12-16', projectName: 'Nytt', description: 'a', minutes: 60, note: '' },
        { date: '2026-12-16', projectName: 'Nytt', description: 'b', minutes: 60, note: '' },
      ]);
    });
    expect(result.current.projects).toHaveLength(1);
  });

  it('tillåter 0 timmar men avvisar negativ tid och saknat projekt', async () => {
    const { result } = await setup();
    await act(async () => {
      await result.current.actions.addEntry({ date: '2026-12-16', projectName: 'X', description: 'Besiktning', minutes: 0, note: '' });
    });
    expect(result.current.entries[0].minutes).toBe(0);
    await expect(result.current.actions.addEntry({ date: '2026-12-16', projectName: 'X', description: '', minutes: -15, note: '' })).rejects.toThrow();
    await expect(result.current.actions.addEntry({ date: '2026-12-16', projectName: ' ', description: '', minutes: 60, note: '' })).rejects.toThrow();
  });

  it('radering kan ångras', async () => {
    const { result } = await setup();
    let id = '';
    await act(async () => {
      id = (await result.current.actions.addEntry({ date: '2026-12-16', projectName: 'A', description: 'x', minutes: 60, note: '' })).id;
    });
    let removed;
    await act(async () => {
      removed = await result.current.actions.deleteEntry(id);
    });
    expect(result.current.entries).toHaveLength(0);
    await act(async () => {
      await result.current.actions.restoreEntry(removed!);
    });
    expect(result.current.entries).toHaveLength(1);
    await db.closeDB();
    expect((await db.loadAll()).entries[0].id).toBe(id);
  });
});

describe('rapporteringsstatus', () => {
  it('markerar, flaggar ändringar efter rapport och kan ångras', async () => {
    const { result } = await setup();
    let ids: string[] = [];
    await act(async () => {
      const a = await result.current.actions.addEntry({ date: '2026-12-14', projectName: 'A', description: 'x', minutes: 480, note: '' });
      const b = await result.current.actions.addEntry({ date: '2026-12-15', projectName: 'A', description: 'y', minutes: 480, note: '' });
      ids = [a.id, b.id];
    });
    let reportId = '';
    await act(async () => {
      reportId = (await result.current.actions.markReported({ entryIds: ids, from: '2026-12-14', to: '2026-12-20', title: 'T', projectIds: [] })).id;
    });
    expect(result.current.entries.every((e) => !isUnreported(e))).toBe(true);
    expect(result.current.reports[0].totalMinutes).toBe(960);

    // Oförändrad sparning ska inte flagga.
    await act(async () => {
      await result.current.actions.updateEntry(ids[0], { date: '2026-12-14', projectName: 'A', description: 'x', minutes: 480, note: '' });
    });
    expect(result.current.entries.find((e) => e.id === ids[0])!.changedAfterReport).toBe(false);

    await act(async () => {
      await result.current.actions.updateEntry(ids[0], { date: '2026-12-14', projectName: 'A', description: 'x', minutes: 450, note: '' });
    });
    const changed = result.current.entries.find((e) => e.id === ids[0])!;
    expect(changed.changedAfterReport).toBe(true);
    expect(isUnreported(changed)).toBe(true);

    // Ändrad parkering räknas också som ändring.
    await act(async () => {
      await result.current.actions.updateEntry(ids[1], { date: '2026-12-15', projectName: 'A', description: 'y', minutes: 480, note: '', parkingOre: 3000 });
    });
    const parked = result.current.entries.find((e) => e.id === ids[1])!;
    expect(parked.parkingOre).toBe(3000);
    expect(parked.changedAfterReport).toBe(true);

    await act(async () => {
      await result.current.actions.undoReport(reportId);
    });
    expect(result.current.reports).toHaveLength(0);
    expect(result.current.entries.every((e) => e.reportId === null && !e.changedAfterReport)).toBe(true);
  });

  it('kräver minst en ej rapporterad registrering', async () => {
    const { result } = await setup();
    await expect(result.current.actions.markReported({ entryIds: [], from: '2026-12-14', to: '2026-12-20', title: 'T', projectIds: [] })).rejects.toThrow();
  });
});
