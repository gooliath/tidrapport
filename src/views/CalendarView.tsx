import { useMemo, useState } from 'react';
import { EntryForm } from '../components/EntryForm';
import { EntryList } from '../components/EntryList';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { sortEntries } from '../lib/report';
import { minutesByDate, missingWorkdays, searchEntries, sumInRange } from '../lib/stats';
import {
  addDays, addMonths, capitalize, endOfISOWeek, endOfMonth, formatDayLong, formatHoursNumber, formatHoursShort,
  formatMonthYear, isoWeek, isoWeekday, parseISODate, startOfISOWeek, startOfMonth, todayISO, WEEKDAYS_SHORT, type ISODate,
} from '../lib/time';
import { useStore } from '../state/store';

export function CalendarView() {
  const [mode, setMode] = useState<'month' | 'search'>('month');
  return (
    <div className="view view-calendar">
      <header className="view-header">
        <h1 className="view-title">{mode === 'month' ? 'Kalender' : 'Sök'}</h1>
        <button
          type="button"
          className="icon-btn icon-btn-lg"
          onClick={() => setMode(mode === 'month' ? 'search' : 'month')}
          aria-label={mode === 'month' ? 'Sök registreringar' : 'Tillbaka till kalendern'}
        >
          <Icon name={mode === 'month' ? 'search' : 'calendar'} size={24} />
        </button>
      </header>
      {mode === 'month' ? <MonthCalendar /> : <SearchPanel />}
    </div>
  );
}

function MonthCalendar() {
  const { entries, settings } = useStore();
  const toast = useToast();
  const today = todayISO();
  const [month, setMonth] = useState(startOfMonth(today));
  const [selected, setSelected] = useState<ISODate>(today);
  const [adding, setAdding] = useState(false);

  const gridStart = startOfISOWeek(month);
  const gridEnd = endOfISOWeek(endOfMonth(month));
  const weeks = useMemo(() => {
    const out: ISODate[][] = [];
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
    return out;
  }, [gridStart, gridEnd]);

  const perDay = useMemo(() => minutesByDate(entries), [entries]);
  const missing = useMemo(() => missingWorkdays(entries, settings.workdays, gridStart, gridEnd, today), [entries, settings.workdays, gridStart, gridEnd, today]);
  const monthTotal = sumInRange(entries, month, endOfMonth(month));
  const selWeek = isoWeek(selected);
  const weekTotal = sumInRange(entries, startOfISOWeek(selected), endOfISOWeek(selected));
  const dayEntries = useMemo(() => sortEntries(entries.filter((e) => e.date === selected)), [entries, selected]);
  const dayTotal = perDay.get(selected) ?? 0;
  const workdays = new Set(settings.workdays);

  const go = (delta: number) => {
    const next = addMonths(month, delta);
    setMonth(next);
    setSelected(next === startOfMonth(today) ? today : next);
  };

  return (
    <>
      <div className="month-nav">
        <button type="button" className="icon-btn" onClick={() => go(-1)} aria-label="Föregående månad">
          <Icon name="chevronLeft" />
        </button>
        <div className="month-title">
          <h2 data-testid="month-title">{capitalize(formatMonthYear(month))}</h2>
          <span className="muted">{formatHoursShort(monthTotal)} denna månad</span>
        </div>
        <button type="button" className="icon-btn" onClick={() => go(1)} aria-label="Nästa månad">
          <Icon name="chevronRight" />
        </button>
      </div>
      {month !== startOfMonth(today) && (
        <button
          type="button"
          className="link-btn center"
          onClick={() => {
            setMonth(startOfMonth(today));
            setSelected(today);
          }}
        >
          Gå till idag
        </button>
      )}

      <div className="calendar" role="grid" aria-label={`Kalender ${formatMonthYear(month)}`}>
        <div className="cal-row cal-head" role="row">
          <span className="cal-week" role="columnheader">
            v.
          </span>
          {WEEKDAYS_SHORT.map((w) => (
            <span key={w} className="cal-dow" role="columnheader">
              {w}
            </span>
          ))}
        </div>
        {weeks.map((days) => {
          const w = isoWeek(days[0]);
          const wTotal = sumInRange(entries, days[0], days[6]);
          return (
            <div className="cal-row" role="row" key={days[0]}>
              <span className="cal-week" role="rowheader" title={`Vecka ${w.week}: ${formatHoursShort(wTotal)}`}>
                <span className="cal-week-no">{w.week}</span>
                {wTotal > 0 && <span className="cal-week-sum">{formatHoursNumber(wTotal)}</span>}
              </span>
              {days.map((d) => {
                const mins = perDay.get(d) ?? 0;
                const has = perDay.has(d);
                const cls = [
                  'cal-day',
                  d.slice(0, 7) !== month.slice(0, 7) && 'is-outside',
                  d === today && 'is-today',
                  d === selected && 'is-selected',
                  has && 'has-entries',
                  missing.has(d) && 'is-missing',
                  !workdays.has(isoWeekday(d)) && 'is-off',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <button
                    key={d}
                    type="button"
                    role="gridcell"
                    className={cls}
                    aria-selected={d === selected}
                    aria-label={`${formatDayLong(d)}${has ? `, ${formatHoursShort(mins)}` : missing.has(d) ? ', saknar registrering' : ''}`}
                    data-date={d}
                    onClick={() => setSelected(d)}
                  >
                    <span className="cal-num">{parseISODate(d).getDate()}</span>
                    <span className="cal-hours">{has ? formatHoursNumber(mins) : missing.has(d) ? '·' : ''}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="legend" aria-hidden="true">
        <span>
          <i className="lg lg-has" /> Registrerad
        </span>
        <span>
          <i className="lg lg-missing" /> Saknar registrering
        </span>
        <span>
          <i className="lg lg-today" /> Idag
        </span>
      </div>

      <section className="day-panel card" aria-live="polite">
        <div className="section-head">
          <div>
            <h2 className="section-title">{capitalize(formatDayLong(selected))}</h2>
            <p className="muted small">
              Vecka {selWeek.week}: {formatHoursShort(weekTotal)} · Dagen: {formatHoursShort(dayTotal)}
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)} aria-label={`Lägg till registrering ${formatDayLong(selected)}`}>
            <Icon name="plus" size={18} /> Lägg till
          </button>
        </div>
        <EntryList entries={dayEntries} empty={missing.has(selected) ? 'Arbetsdag utan registrering.' : 'Inga registreringar.'} />
      </section>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Ny registrering" size="full">
        {adding && (
          <EntryForm
            key={selected}
            date={selected}
            draftKey={`new:${selected}`}
            onSaved={() => {
              setAdding(false);
              toast({ message: 'Registreringen sparades.', tone: 'success' });
            }}
          />
        )}
      </Sheet>
    </>
  );
}

function SearchPanel() {
  const { entries, projects } = useStore();
  const [query, setQuery] = useState('');
  const [projectId, setProjectId] = useState('');
  const [from, setFrom] = useState<ISODate | ''>('');
  const [to, setTo] = useState<ISODate | ''>('');
  const results = useMemo(() => searchEntries(entries, projects, query, { projectId, from, to }), [entries, projects, query, projectId, from, to]);
  const total = results.reduce((a, e) => a + e.minutes, 0);
  const active = query.trim() || projectId || from || to;
  const sortedProjects = [...projects].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'sv'));

  return (
    <div className="search">
      <div className="input-wrap search-wrap">
        <Icon name="search" size={20} className="input-icon" />
        <input
          type="search"
          className="input has-icon"
          placeholder="Sök arbete, projekt eller anteckning"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
          aria-label="Sök"
          autoFocus
        />
      </div>
      <div className="filters">
        <label className="field">
          <span className="label">Projekt</span>
          <select className="input select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Alla projekt</option>
            {sortedProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.archived ? ' (arkiverat)' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="field-pair">
          <label className="field">
            <span className="label">Från</span>
            <input type="date" className="input" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">Till</span>
            <input type="date" className="input" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        {active && (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setQuery('');
              setProjectId('');
              setFrom('');
              setTo('');
            }}
          >
            Rensa filter
          </button>
        )}
      </div>
      <div className="section-head">
        <h2 className="section-title">{results.length === 1 ? '1 registrering' : `${results.length} registreringar`}</h2>
        <span className="section-sum">{formatHoursShort(total)}</span>
      </div>
      <EntryList entries={results.slice(0, 300)} showDate empty={entries.length ? 'Inga träffar.' : 'Inga registreringar ännu.'} />
      {results.length > 300 && <p className="muted small center">Visar de 300 senaste. Förfina sökningen för att se fler.</p>}
    </div>
  );
}
