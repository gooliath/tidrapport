import { describe, expect, it } from 'vitest';
import { missingWorkdays, previousEntryDay, recentProjects, searchEntries, sumInRange, unreportedMinutes } from '../../src/lib/stats';
import { backupDue } from '../../src/views/backupStatus';
import { DEFAULT_SETTINGS } from '../../src/db/types';
import { entry, project } from './fixtures';

const a = project('Villa Andersson', { customer: 'Anna', lastUsedAt: '2026-12-10T00:00:00Z' });
const b = project('Eriksson', { lastUsedAt: '2026-12-16T00:00:00Z' });
const c = project('Gammalt', { archived: true, lastUsedAt: '2026-12-17T00:00:00Z' });
const list = [
  entry('2026-12-07', a, 'Rivning av kök', 480),
  entry('2026-12-08', a, 'Golvläggning', 480, { reportId: 'r', reportedAt: 'x' }),
  entry('2026-12-10', b, 'Fönsterbyte', 240, { note: 'Material från Beijer' }),
  entry('2026-12-10', a, 'Lister', 240),
];

describe('statistik', () => {
  it('summerar perioder och ej rapporterat', () => {
    expect(sumInRange(list, '2026-12-07', '2026-12-13')).toBe(1440);
    expect(unreportedMinutes(list)).toBe(960);
  });

  it('markerar passerade arbetsdagar utan registrering från första registreringen', () => {
    const missing = missingWorkdays(list, [1, 2, 3, 4, 5], '2026-11-30', '2026-12-20', '2026-12-16');
    expect([...missing].sort()).toEqual(['2026-12-09', '2026-12-11', '2026-12-14', '2026-12-15']);
  });

  it('föreslår senast använda aktiva projekt först', () => {
    expect(recentProjects([a, b, c]).map((p) => p.name)).toEqual(['Eriksson', 'Villa Andersson']);
  });

  it('hittar föregående dag med registreringar', () => {
    expect(previousEntryDay(list, '2026-12-16')).toBe('2026-12-10');
    expect(previousEntryDay(list, '2026-12-07')).toBeNull();
  });

  it('söker i beskrivning, anteckning, projekt och kund samt filtrerar', () => {
    expect(searchEntries(list, [a, b], 'beijer', { projectId: '', from: '', to: '' })).toHaveLength(1);
    expect(searchEntries(list, [a, b], 'anna', { projectId: '', from: '', to: '' })).toHaveLength(3);
    expect(searchEntries(list, [a, b], 'KÖK', { projectId: '', from: '', to: '' })).toHaveLength(1);
    expect(searchEntries(list, [a, b], '', { projectId: a.id, from: '2026-12-08', to: '2026-12-10' })).toHaveLength(2);
  });
});

describe('påminnelse om säkerhetskopiering', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  it('påminner när senaste kopian är äldre än intervallet', () => {
    expect(backupDue({ ...DEFAULT_SETTINGS, lastBackupAt: '2026-12-01T00:00:00Z' }, 10, now)).toBe(true);
    expect(backupDue({ ...DEFAULT_SETTINGS, lastBackupAt: '2026-12-14T00:00:00Z' }, 10, now)).toBe(false);
    expect(backupDue({ ...DEFAULT_SETTINGS, lastBackupAt: null, installedAt: '2026-12-16T00:00:00Z' }, 6, now)).toBe(true);
    expect(backupDue({ ...DEFAULT_SETTINGS, lastBackupAt: null, installedAt: '2026-12-16T00:00:00Z' }, 2, now)).toBe(false);
    expect(backupDue({ ...DEFAULT_SETTINGS, backupReminderDays: 0 }, 10, now)).toBe(false);
    expect(backupDue(DEFAULT_SETTINGS, 0, now)).toBe(false);
  });
});
