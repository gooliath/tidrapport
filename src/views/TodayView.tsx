import { useMemo } from 'react';
import { EntryForm } from '../components/EntryForm';
import { EntryList } from '../components/EntryList';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { sortEntries } from '../lib/report';
import { sumInRange, unreportedMinutes } from '../lib/stats';
import {
  capitalize, endOfISOWeek, endOfMonth, formatDayLong, formatDayShort, formatHoursShort, isoWeek, MONTHS,
  parseISODate, startOfISOWeek, startOfMonth, todayISO, WEEKDAYS,
} from '../lib/time';
import { useStore } from '../state/store';
import { backupDue } from './backupStatus';

export function TodayView({ onOpenSettings, onNavigate }: { onOpenSettings: () => void; onNavigate: (tab: 'export' | 'settings') => void }) {
  const { entries, settings } = useStore();
  const toast = useToast();
  const today = todayISO();
  const d = parseISODate(today);
  const week = isoWeek(today);

  const stats = useMemo(
    () => ({
      day: sumInRange(entries, today, today),
      week: sumInRange(entries, startOfISOWeek(today), endOfISOWeek(today)),
      month: sumInRange(entries, startOfMonth(today), endOfMonth(today)),
      unreported: unreportedMinutes(entries),
    }),
    [entries, today],
  );
  const todays = useMemo(() => sortEntries(entries.filter((e) => e.date === today)), [entries, today]);
  const showBackup = backupDue(settings, entries.length);
  const firstName = settings.userName.trim().split(/\s+/)[0];

  return (
    <div className="view view-today">
      <header className="view-header">
        <div>
          <p className="eyebrow">
            Vecka {week.week} · {d.getDate()} {MONTHS[d.getMonth()]} {d.getFullYear()}
          </p>
          <h1 className="view-title">{capitalize(WEEKDAYS[(d.getDay() + 6) % 7])}</h1>
          {firstName && <p className="greeting">Hej {firstName}!</p>}
        </div>
        <button type="button" className="icon-btn icon-btn-lg" onClick={onOpenSettings} aria-label="Inställningar">
          <Icon name="gear" size={26} />
        </button>
      </header>

      <section className="stats" aria-label="Arbetade timmar">
        <div className="stat stat-primary">
          <span className="stat-label">Idag</span>
          <span className="stat-value" data-testid="stat-today">{formatHoursShort(stats.day)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Vecka {week.week}</span>
          <span className="stat-value" data-testid="stat-week">{formatHoursShort(stats.week)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">{capitalize(MONTHS[d.getMonth()])}</span>
          <span className="stat-value" data-testid="stat-month">{formatHoursShort(stats.month)}</span>
        </div>
      </section>

      {stats.unreported > 0 && (
        <button type="button" className="pill-link" onClick={() => onNavigate('export')}>
          <Icon name="clock" size={18} />
          <span>
            <strong>{formatHoursShort(stats.unreported)}</strong> ej rapporterade
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
      )}

      {showBackup && (
        <button type="button" className="notice notice-warn notice-btn" onClick={() => onNavigate('settings')}>
          <Icon name="shield" size={20} />
          <span>
            <strong>Dags att säkerhetskopiera.</strong>{' '}
            {settings.lastBackupAt ? `Senaste kopian gjordes ${formatDayLong(settings.lastBackupAt.slice(0, 10), false)}.` : 'Du har ingen säkerhetskopia ännu.'}
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
      )}

      <section className="card" aria-labelledby="quick-title">
        <h2 className="section-title" id="quick-title">
          Registrera arbete
        </h2>
        <EntryForm
          compact
          draftKey="quick"
          onSaved={(e) =>
            toast({
              message: e.date === today ? 'Registreringen sparades.' : `Sparat för ${formatDayShort(e.date).toLowerCase()}.`,
              tone: 'success',
            })
          }
        />
      </section>

      <section aria-labelledby="today-title">
        <div className="section-head">
          <h2 className="section-title" id="today-title">
            Dagens registreringar
          </h2>
          {todays.length > 0 && <span className="section-sum">{formatHoursShort(stats.day)}</span>}
        </div>
        <EntryList entries={todays} empty="Inga registreringar idag ännu." />
      </section>
    </div>
  );
}
