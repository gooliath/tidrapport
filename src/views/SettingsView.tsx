import { useEffect, useRef, useState } from 'react';
import { DurationInput } from '../components/DurationInput';
import { Icon } from '../components/Icon';
import { InstallGuide } from '../components/InstallGuide';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import type { Theme } from '../db/types';
import { backupFilename, createBackup, serializeBackup, validateBackup, type BackupFile } from '../lib/backup';
import { shareFile } from '../lib/share';
import { formatBytes, persistenceState, requestPersistence, storageEstimate, type PersistState } from '../lib/storage';
import { formatDayLong, WEEKDAYS_SHORT } from '../lib/time';
import { useStore } from '../state/store';
import { CalendarImportSection } from './CalendarImport';
import { Toggle } from './ExportView';
import { ReminderSection } from './ReminderSection';

export function SettingsView({ onBack, onShowIntro }: { onBack: () => void; onShowIntro: () => void }) {
  const { settings, actions, entries, projects, reports } = useStore();
  const toast = useToast();
  const [userName, setUserName] = useState(settings.userName);
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [persist, setPersist] = useState<PersistState | null>(null);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [pending, setPending] = useState<{ backup: BackupFile; warnings: string[] } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [importErrors, setImportErrors] = useState<string[] | null>(null);
  const [showInstall, setShowInstall] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void persistenceState().then(setPersist);
    void storageEstimate().then(setUsage);
  }, []);

  const doBackup = async () => {
    try {
      const backup = createBackup({ entries, projects, reports, settings }, __APP_VERSION__);
      const blob = new Blob([serializeBackup(backup)], { type: 'application/json' });
      const result = await shareFile(blob, backupFilename(), 'Tidrapport – säkerhetskopia');
      if (result === 'cancelled') return;
      await actions.recordBackup();
      toast({
        message: result === 'downloaded' ? 'Säkerhetskopian har laddats ner.' : 'Säkerhetskopian skapades.',
        tone: 'success',
      });
    } catch (err) {
      console.error(err);
      toast({ message: 'Det gick inte att skapa säkerhetskopian.', tone: 'error' });
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateBackup(text);
      if (!result.ok) {
        setImportErrors(result.errors);
        return;
      }
      setPending({ backup: result.backup, warnings: result.warnings });
    } catch {
      setImportErrors(['Filen kunde inte läsas.']);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const merge = async () => {
    if (!pending) return;
    try {
      const stats = await actions.mergeBackup(pending.backup);
      setPending(null);
      const parts = [`${stats.newEntries} nya registreringar`];
      if (stats.updatedEntries) parts.push(`${stats.updatedEntries} uppdaterade`);
      if (stats.duplicateEntries) parts.push(`${stats.duplicateEntries} dubbletter hoppades över`);
      toast({ message: `Import klar: ${parts.join(', ')}.`, tone: 'success', duration: 6000 });
    } catch (err) {
      console.error(err);
      toast({ message: 'Importen misslyckades. Inga ändringar gjordes.', tone: 'error' });
    }
  };

  const replace = async () => {
    if (!pending) return;
    setConfirmReplace(false);
    try {
      await actions.replaceWithBackup(pending.backup);
      setPending(null);
      toast({ message: 'All data återställdes från säkerhetskopian.', tone: 'success' });
    } catch (err) {
      console.error(err);
      toast({ message: 'Återställningen misslyckades. Inga ändringar gjordes.', tone: 'error' });
    }
  };

  const workdays = new Set(settings.workdays);

  return (
    <div className="view view-settings">
      <header className="view-header view-header-sub">
        <button type="button" className="back-btn" onClick={onBack}>
          <Icon name="chevronLeft" /> Tillbaka
        </button>
        <h1 className="view-title">Inställningar</h1>
      </header>

      <section className="group">
        <h2 className="group-title">Uppgifter</h2>
        <div className="card stack">
          <label className="field">
            <span className="label">Ditt namn</span>
            <input
              className="input"
              value={userName}
              autoComplete="name"
              autoCapitalize="words"
              onChange={(e) => setUserName(e.target.value)}
              onBlur={() => userName !== settings.userName && void actions.updateSettings({ userName: userName.trim() })}
            />
          </label>
          <label className="field">
            <span className="label">Företagsnamn (valfritt)</span>
            <input
              className="input"
              value={companyName}
              autoComplete="organization"
              onChange={(e) => setCompanyName(e.target.value)}
              onBlur={() => companyName !== settings.companyName && void actions.updateSettings({ companyName: companyName.trim() })}
            />
          </label>
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Arbetstid</h2>
        <div className="card stack">
          <div className="field">
            <span className="label">Förvald arbetstid</span>
            <DurationInput value={settings.defaultMinutes} onChange={(m) => m > 0 && void actions.updateSettings({ defaultMinutes: m })} />
          </div>
          <div className="field">
            <span className="label">Normala arbetsdagar</span>
            <div className="weekday-picker" role="group" aria-label="Normala arbetsdagar">
              {WEEKDAYS_SHORT.map((w, i) => {
                const day = i + 1;
                const on = workdays.has(day);
                return (
                  <button
                    key={w}
                    type="button"
                    className={`weekday${on ? ' is-active' : ''}`}
                    aria-pressed={on}
                    onClick={() => {
                      const next = on ? settings.workdays.filter((d) => d !== day) : [...settings.workdays, day].sort();
                      void actions.updateSettings({ workdays: next });
                    }}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
            <p className="muted small">Passerade arbetsdagar utan registrering markeras i kalendern.</p>
          </div>
        </div>
      </section>

      <ReminderSection />

      <section className="group">
        <h2 className="group-title">Utseende</h2>
        <div className="segmented" role="radiogroup" aria-label="Tema">
          {(
            [
              ['auto', 'Automatiskt'],
              ['light', 'Ljust'],
              ['dark', 'Mörkt'],
            ] as [Theme, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={settings.theme === value}
              className={`segment${settings.theme === value ? ' is-active' : ''}`}
              onClick={() => void actions.updateSettings({ theme: value })}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Export</h2>
        <div className="card stack">
          <Toggle label="Ta med övriga anteckningar" checked={settings.exportIncludeNotes} onChange={(v) => void actions.updateSettings({ exportIncludeNotes: v })} />
          <Toggle label="Ta med kundnamn" checked={settings.exportIncludeCustomer} onChange={(v) => void actions.updateSettings({ exportIncludeCustomer: v })} />
          <Toggle label="Ta med mitt namn och företag" checked={settings.exportIncludeName} onChange={(v) => void actions.updateSettings({ exportIncludeName: v })} />
        </div>
      </section>

      <CalendarImportSection />

      <section className="group" id="backup">
        <h2 className="group-title">Säkerhetskopiering</h2>
        <div className="card stack">
          <p className="backup-status">
            <Icon name="shield" size={20} />
            <span>
              {settings.lastBackupAt ? (
                <>
                  Senaste säkerhetskopia: <strong>{formatDayLong(settings.lastBackupAt.slice(0, 10))}</strong>
                </>
              ) : (
                'Ingen säkerhetskopia har skapats ännu.'
              )}
            </span>
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => void doBackup()}>
            <Icon name="download" /> Skapa säkerhetskopia
          </button>
          <p className="muted small">
            Välj <strong>Spara i Filer</strong> i delningsmenyn och spara i iCloud Drive. Kopian innehåller alla registreringar, projekt och inställningar.
          </p>
          <button type="button" className="btn btn-secondary btn-block" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" /> Återställ från säkerhetskopia
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            aria-label="Välj säkerhetskopia"
            data-testid="backup-file-input"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <label className="field">
            <span className="label">Påminnelse om säkerhetskopiering</span>
            <select
              className="input select"
              value={settings.backupReminderDays}
              onChange={(e) => void actions.updateSettings({ backupReminderDays: Number(e.target.value) })}
            >
              <option value={3}>Var 3:e dag</option>
              <option value={7}>Varje vecka</option>
              <option value={14}>Varannan vecka</option>
              <option value={30}>Varje månad</option>
              <option value={0}>Aldrig</option>
            </select>
          </label>
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Lagring</h2>
        <div className="card stack">
          <p className="small">
            All data sparas endast på den här telefonen.{' '}
            {entries.length} registreringar och {projects.length} projekt
            {usage ? ` använder ${formatBytes(usage.usage)}.` : '.'}
          </p>
          <p className="small">
            Beständig lagring:{' '}
            <strong>{persist === 'granted' ? 'Aktiverad' : persist === 'denied' ? 'Inte beviljad' : persist === 'unsupported' ? 'Stöds inte' : '…'}</strong>
          </p>
          {persist === 'denied' && (
            <button type="button" className="btn btn-secondary btn-block" onClick={() => void requestPersistence().then(setPersist)}>
              Begär beständig lagring
            </button>
          )}
          <p className="muted small">
            På iPhone skyddas datan bäst genom att appen läggs till på hemskärmen och att du regelbundet sparar säkerhetskopior i Filer. Rensa inte
            webbplatsdata för sidan i Safaris inställningar.
          </p>
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Installera på iPhone</h2>
        <div className="card stack">
          <button type="button" className="disclosure" onClick={() => setShowInstall(!showInstall)} aria-expanded={showInstall}>
            Visa installationsinstruktioner
            <Icon name="chevronRight" size={18} className={`disclosure-chev${showInstall ? ' is-open' : ''}`} />
          </button>
          {showInstall && <InstallGuide />}
          <button type="button" className="btn btn-ghost btn-block" onClick={onShowIntro}>
            Visa introduktionen igen
          </button>
        </div>
      </section>

      <footer className="about">
        <p>
          <strong>Tidrapport</strong> version {__APP_VERSION__}
        </p>
        <p className="muted small">Byggd {__BUILD_DATE__} · Fungerar offline · Dina tider lämnar aldrig telefonen utan att du delar dem</p>
      </footer>

      <Sheet open={!!pending} onClose={() => setPending(null)} title="Återställ säkerhetskopia">
        {pending && (
          <div className="stack">
            <p>
              Säkerhetskopia från <strong>{formatDayLong(pending.backup.exportedAt.slice(0, 10))}</strong> med {pending.backup.counts.entries} registreringar,{' '}
              {pending.backup.counts.projects} projekt och {pending.backup.counts.reports} rapporteringsperioder.
            </p>
            {pending.warnings.length > 0 && (
              <ul className="notice notice-warn warn-list">
                {pending.warnings.slice(0, 5).map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            <button type="button" className="btn btn-primary btn-block" onClick={() => void merge()}>
              Slå samman med befintlig data
            </button>
            <p className="muted small">Rekommenderas. Nya registreringar läggs till och dubbletter hoppas över. Inget raderas.</p>
            <button type="button" className="btn btn-ghost btn-block btn-danger-text" onClick={() => setConfirmReplace(true)}>
              Ersätt all data
            </button>
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={confirmReplace}
        title="Ersätt all data?"
        message={
          <p>
            Alla nuvarande registreringar ({entries.length}), projekt och inställningar ersätts med innehållet i säkerhetskopian. Skapa gärna en
            säkerhetskopia av nuvarande data först.
          </p>
        }
        confirmLabel="Ersätt all data"
        danger
        onCancel={() => setConfirmReplace(false)}
        onConfirm={() => void replace()}
      />
      <Sheet open={!!importErrors} onClose={() => setImportErrors(null)} title="Filen kan inte importeras">
        {importErrors && (
          <div className="stack">
            <ul className="notice notice-warn warn-list">
              {importErrors.slice(0, 8).map((e) => (
                <li key={e}>{e}</li>
              ))}
              {importErrors.length > 8 && <li>…och {importErrors.length - 8} fel till.</li>}
            </ul>
            <p className="muted small">Ingen data har ändrats.</p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => setImportErrors(null)}>
              OK
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
