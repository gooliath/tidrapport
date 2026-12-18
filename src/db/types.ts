import type { ISODate } from '../lib/time';

export interface Entry {
  id: string;
  date: ISODate;
  projectId: string;
  description: string;
  /** Arbetstid i hela minuter. */
  minutes: number;
  note: string;
  /** Parkeringskostnad i ören (0 = ingen). */
  parkingOre: number;
  createdAt: string;
  updatedAt: string;
  /** Rapporteringsperiod som registreringen markerats som rapporterad i, annars null. */
  reportId: string | null;
  reportedAt: string | null;
  /** Sant om registreringen ändrats efter att den markerats som rapporterad. */
  changedAfterReport: boolean;
  /** Källa vid import, t.ex. kalenderhändelsens id. Skyddar mot dubbletter vid ny import. */
  externalId?: string;
}

export interface Project {
  id: string;
  name: string;
  customer: string;
  address: string;
  notes: string;
  color: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
}

/** En markerad rapporteringsperiod. */
export interface Report {
  id: string;
  createdAt: string;
  from: ISODate;
  to: ISODate;
  title: string;
  projectIds: string[];
  entryIds: string[];
  totalMinutes: number;
}

export type Theme = 'auto' | 'light' | 'dark';

export interface Settings {
  userName: string;
  companyName: string;
  defaultMinutes: number;
  /** ISO-veckodagar 1–7 som räknas som normala arbetsdagar. */
  workdays: number[];
  theme: Theme;
  exportIncludeNotes: boolean;
  exportIncludeName: boolean;
  exportIncludeCustomer: boolean;
  backupReminderDays: number;
  lastBackupAt: string | null;
  onboardingDone: boolean;
  installedAt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  userName: '',
  companyName: '',
  defaultMinutes: 8 * 60,
  workdays: [1, 2, 3, 4, 5],
  theme: 'auto',
  exportIncludeNotes: false,
  exportIncludeName: true,
  exportIncludeCustomer: false,
  backupReminderDays: 7,
  lastBackupAt: null,
  onboardingDone: false,
  installedAt: new Date(0).toISOString(),
};

export interface MetaRecord<T = unknown> {
  key: string;
  value: T;
}

export const PROJECT_COLORS = [
  '#3f7d5a', // skogsgrön
  '#6f9a5c', // mossa
  '#2f6f73', // petrol
  '#4f6d8f', // stålblå
  '#8a6a9c', // ljung
  '#b0644b', // tegel
  '#c08a3e', // ockra
  '#8c7b6b', // ek
  '#5b6166', // grafit
] as const;
