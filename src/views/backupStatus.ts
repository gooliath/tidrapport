import type { Settings } from '../db/types';

/** Påminn om säkerhetskopiering när det finns data och senaste kopian är för gammal. */
export function backupDue(settings: Settings, entryCount: number, now: Date = new Date()): boolean {
  if (entryCount === 0 || settings.backupReminderDays <= 0) return false;
  if (!settings.lastBackupAt) {
    // Ge några dagars andrum efter första användningen.
    const installed = Date.parse(settings.installedAt);
    return entryCount >= 5 || (Number.isFinite(installed) && now.getTime() - installed > 3 * 86_400_000);
  }
  return now.getTime() - Date.parse(settings.lastBackupAt) > settings.backupReminderDays * 86_400_000;
}
