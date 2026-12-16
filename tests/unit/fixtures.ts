import type { Entry, Project } from '../../src/db/types';

let n = 0;
export function project(name: string, extra: Partial<Project> = {}): Project {
  n++;
  return {
    id: `p-${name.toLowerCase().replace(/\s+/g, '-')}`,
    name,
    customer: '',
    address: '',
    notes: '',
    color: '#3f7d5a',
    archived: false,
    createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}.000Z`,
    updatedAt: '2026-01-01T00:00:00.000Z',
    lastUsedAt: null,
    ...extra,
  };
}

export function entry(date: string, p: Project, description: string, minutes: number, extra: Partial<Entry> = {}): Entry {
  n++;
  return {
    id: `e-${n}`,
    date,
    projectId: p.id,
    description,
    minutes,
    note: '',
    parkingOre: 0,
    createdAt: `${date}T16:00:${String(n % 60).padStart(2, '0')}.000Z`,
    updatedAt: `${date}T16:00:00.000Z`,
    reportId: null,
    reportedAt: null,
    changedAfterReport: false,
    ...extra,
  };
}
