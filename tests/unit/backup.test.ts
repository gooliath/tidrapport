import { describe, expect, it } from 'vitest';
import { backupFilename, createBackup, planMerge, serializeBackup, validateBackup } from '../../src/lib/backup';
import { DEFAULT_SETTINGS } from '../../src/db/types';
import { entry, project } from './fixtures';

const villa = project('Villa Andersson');
const eriksson = project('Eriksson');
const data = {
  entries: [entry('2026-12-14', villa, 'Väggar', 480), entry('2026-12-15', eriksson, 'Kök', 450, { note: 'åäö "citat"' })],
  projects: [villa, eriksson],
  reports: [],
  settings: { ...DEFAULT_SETTINGS, userName: 'Patrik', onboardingDone: true },
};

describe('säkerhetskopia', () => {
  it('skapas med versionsinformation och kan läsas tillbaka oförändrad', () => {
    const b = createBackup(data, '1.0.0', new Date('2026-12-16T10:00:00Z'));
    expect(b.format).toBe(1);
    expect(b.schemaVersion).toBe(1);
    expect(b.counts).toEqual({ entries: 2, projects: 2, reports: 0 });
    const res = validateBackup(serializeBackup(b));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.backup.data.entries).toEqual(data.entries);
    expect(res.backup.data.projects).toEqual(data.projects);
    expect(res.backup.data.settings.userName).toBe('Patrik');
  });

  it('har ett filnamn med datum', () => {
    expect(backupFilename(new Date(2026, 11, 16, 9, 5))).toBe('tidrapport-sakerhetskopia-2026-12-16-0905.json');
  });

  it.each([
    ['inte JSON', 'hej', 'giltig JSON'],
    ['annan app', JSON.stringify({ app: 'annat' }), 'inte en säkerhetskopia'],
    ['saknar format', JSON.stringify({ app: 'tidrapport', data: {} }), 'formatnummer'],
    ['nyare format', JSON.stringify({ app: 'tidrapport', format: 99, data: {} }), 'nyare version'],
    ['saknar data', JSON.stringify({ app: 'tidrapport', format: 1 }), 'saknar registreringar'],
  ])('avvisar fil: %s', (_name, input, message) => {
    const res = validateBackup(input);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.join(' ')).toContain(message);
  });

  it('avvisar ogiltiga registreringar', () => {
    const b = JSON.parse(serializeBackup(createBackup(data, '1.0.0')));
    b.data.entries[0].minutes = 7.5;
    b.data.entries[1].date = '2026-13-01';
    b.data.entries.push({ ...b.data.entries[0], id: 'x', minutes: 60, projectId: 'saknas' });
    const res = validateBackup(b);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toHaveLength(3);
  });

  it('fyller i saknade valfria fält', () => {
    const res = validateBackup({
      app: 'tidrapport',
      format: 1,
      data: { projects: [{ id: 'p', name: 'P' }], entries: [{ id: 'e', date: '2026-12-16', minutes: 60, projectId: 'p' }] },
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.backup.data.entries[0]).toMatchObject({ description: '', note: '', parkingOre: 0, reportId: null, changedAfterReport: false });
      expect(res.backup.data.settings.defaultMinutes).toBe(480);
    }
  });
});

describe('sammanslagning skyddar mot dubbletter', () => {
  it('hoppar över identiska poster vid import av samma fil två gånger', () => {
    const plan = planMerge({ entries: data.entries, projects: data.projects, reports: [] }, data);
    expect(plan.entries).toHaveLength(0);
    expect(plan.stats.duplicateEntries).toBe(2);
    expect(plan.stats.newProjects).toBe(0);
  });

  it('känner igen dubbletter med annat id men samma innehåll och projekt med samma namn', () => {
    const otherVilla = { ...villa, id: 'annat-id', name: 'villa andersson ' };
    const incoming = {
      ...data,
      projects: [otherVilla],
      entries: [{ ...data.entries[0], id: 'nytt-id', projectId: 'annat-id' }, entry('2026-12-16', otherVilla, 'Ny', 60)],
    };
    const plan = planMerge({ entries: data.entries, projects: data.projects, reports: [] }, incoming);
    expect(plan.stats.duplicateEntries).toBe(1);
    expect(plan.stats.newEntries).toBe(1);
    expect(plan.stats.matchedProjects).toBe(1);
    expect(plan.projects).toHaveLength(0);
    expect(plan.entries[0].projectId).toBe(villa.id);
  });

  it('tar den nyare versionen av en ändrad registrering', () => {
    const newer = { ...data.entries[0], minutes: 500, updatedAt: '2027-01-01T00:00:00.000Z' };
    const plan = planMerge({ entries: data.entries, projects: data.projects, reports: [] }, { ...data, entries: [newer] });
    expect(plan.stats.updatedEntries).toBe(1);
    expect(plan.entries[0].minutes).toBe(500);
  });
});
