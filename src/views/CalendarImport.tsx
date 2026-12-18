import { useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { parseIcs, toCandidates, type FieldSource, type IcsEvent, type ImportCandidate, type ImportMapping } from '../lib/ics';
import { formatDateCompact, formatDayShort, formatHoursShort, todayISO } from '../lib/time';
import { useStore } from '../state/store';

const norm = (s: string) => s.trim().toLocaleLowerCase('sv-SE').replace(/\s+/g, ' ');
const MAX_ROWS = 400;

/** Inställningssektion: importera tider från en kalenderfil (.ics). */
export function CalendarImportSection() {
  const input = useRef<HTMLInputElement>(null);
  const [events, setEvents] = useState<IcsEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const parsed = parseIcs(text, { until: end }).filter((e) => e.start <= end);
      if (parsed.length === 0) {
        setError('Kalenderfilen innehåller inga händelser fram till idag.');
        return;
      }
      setEvents(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Filen kunde inte läsas.');
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  return (
    <section className="group">
      <h2 className="group-title">Importera från kalendern</h2>
      <div className="card stack">
        <p className="small">Flytta över tider som du tidigare skrivit i iPhones kalender. Du ser alla händelser innan något sparas och väljer själv vilka som ska med.</p>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => input.current?.click()}>
          <Icon name="calendar" /> Välj kalenderfil (.ics)
        </button>
        <input
          ref={input}
          type="file"
          accept=".ics,text/calendar"
          className="visually-hidden"
          aria-label="Välj kalenderfil"
          data-testid="ics-file-input"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <button type="button" className="disclosure" onClick={() => setShowHelp(!showHelp)} aria-expanded={showHelp}>
          Så hämtar du kalenderfilen
          <Icon name="chevronRight" size={18} className={`disclosure-chev${showHelp ? ' is-open' : ''}`} />
        </button>
        {showHelp && <IcsHelp />}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <ImportSheet events={events} onClose={() => setEvents(null)} />
    </section>
  );
}

function IcsHelp() {
  return (
    <div className="install-guide small">
      <p>
        <strong>Med en dator (enklast):</strong> logga in på icloud.com, öppna Kalender, tryck på delningsikonen bredvid kalendern och slå på{' '}
        <strong>Offentlig kalender</strong>. Kopiera länken, byt <span className="code">webcal://</span> mot <span className="code">https://</span> och öppna
        den – då laddas en .ics-fil ner. På en Mac kan du i stället välja kalendern i appen Kalender och sedan Arkiv → Exportera.
      </p>
      <p>
        <strong>Bara iPhone:</strong> öppna Kalender → Kalendrar → <strong>ⓘ</strong> vid kalendern → slå på <strong>Offentlig kalender</strong> och
        välj <strong>Dela länk</strong> → Kopiera. Klistra in länken i Safari, byt <span className="code">webcal://</span> mot{' '}
        <span className="code">https://</span> och spara filen i Filer. Fungerar inte det kan en app från App Store som exporterar kalendrar till .ics
        användas.
      </p>
      <p>Stäng av Offentlig kalender igen när du är klar. Filen läses bara på telefonen och skickas ingenstans.</p>
    </div>
  );
}

function ImportSheet({ events, onClose }: { events: IcsEvent[] | null; onClose: () => void }) {
  const { entries, settings, actions } = useStore();
  const toast = useToast();
  const [mapping, setMapping] = useState<ImportMapping>({ project: 'summary', description: 'description', timeFallback: 'default' });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [deselected, setDeselected] = useState<Set<string>>(new Set());
  const [selectedDupes, setSelectedDupes] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [lastEvents, setLastEvents] = useState(events);
  if (events !== lastEvents) {
    setLastEvents(events);
    setDeselected(new Set());
    setSelectedDupes(new Set());
    setQuery('');
    setFrom('');
    setTo('');
  }

  const all = useMemo(
    () => (events ? toCandidates(events, mapping, settings.defaultMinutes, settings.workdays) : []),
    [events, mapping, settings.defaultMinutes, settings.workdays],
  );
  const range = useMemo(() => {
    if (all.length === 0) return { min: todayISO(), max: todayISO() };
    return { min: all[0].date, max: all[all.length - 1].date };
  }, [all]);

  const duplicateKeys = useMemo(() => {
    const ext = new Set(entries.map((e) => e.externalId).filter(Boolean));
    const fps = new Set(entries.map((e) => `${e.date}|${e.minutes}|${norm(e.description)}`));
    const out = new Set<string>();
    for (const c of all) if (ext.has(c.key) || fps.has(`${c.date}|${c.minutes}|${norm(c.description)}`)) out.add(c.key);
    return out;
  }, [all, entries]);

  const visible = useMemo(() => {
    const q = norm(query);
    return all.filter(
      (c) =>
        (!from || c.date >= from) &&
        (!to || c.date <= to) &&
        (!q || norm(`${c.event.summary} ${c.event.description} ${c.event.location}`).includes(q)),
    );
  }, [all, from, to, query]);

  const isSelected = (c: ImportCandidate) => (duplicateKeys.has(c.key) ? selectedDupes.has(c.key) : !deselected.has(c.key));
  const toggle = (c: ImportCandidate) => {
    if (duplicateKeys.has(c.key)) {
      setSelectedDupes((s) => {
        const n = new Set(s);
        if (n.has(c.key)) n.delete(c.key);
        else n.add(c.key);
        return n;
      });
    } else {
      setDeselected((s) => {
        const n = new Set(s);
        if (n.has(c.key)) n.delete(c.key);
        else n.add(c.key);
        return n;
      });
    }
  };
  const setAll = (on: boolean) => {
    const keys = visible.map((c) => c.key);
    setDeselected((s) => {
      const n = new Set(s);
      for (const k of keys) if (!duplicateKeys.has(k)) (on ? n.delete(k) : n.add(k));
      return n;
    });
    if (!on)
      setSelectedDupes((s) => {
        const n = new Set(s);
        for (const k of keys) n.delete(k);
        return n;
      });
  };

  const chosen = visible.filter(isSelected);
  const chosenMinutes = chosen.reduce((a, c) => a + c.minutes, 0);
  const dupesVisible = visible.filter((c) => duplicateKeys.has(c.key)).length;

  const doImport = async () => {
    setBusy(true);
    try {
      await actions.addEntries(
        chosen.map((c) => ({
          date: c.date,
          projectName: c.projectName,
          description: c.description,
          minutes: c.minutes,
          note: '',
          externalId: c.key,
        })),
      );
      toast({ message: `${chosen.length} registreringar (${formatHoursShort(chosenMinutes)}) importerades.`, tone: 'success', duration: 6000 });
      onClose();
    } catch (err) {
      toast({ message: err instanceof Error ? err.message : 'Importen misslyckades.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const sourceLabel: Record<ImportCandidate['timeSource'], string> = {
    text: 'tid från texten',
    duration: 'tid från klockslaget',
    default: 'tid saknas – förvald tid används',
  };

  return (
    <Sheet open={!!events} onClose={onClose} title="Importera från kalendern" size="full">
      {events && (
        <div className="stack import">
          <p className="muted small">
            {all.length} händelser från {formatDateCompact(range.min)} till {formatDateCompact(range.max)}. Arbetstiden läses från anteckningarna,
            t.ex. ”8tim” eller ”7,5 tim”, och den raden tas bort ur beskrivningen. Händelsens klockslag används inte.
          </p>

          <MappingChoice
            label="Arbetsplats hämtas från"
            value={mapping.project}
            options={[
              ['summary', 'Titel'],
              ['location', 'Plats'],
            ]}
            onChange={(v) => setMapping({ ...mapping, project: v as ImportMapping['project'] })}
          />
          <MappingChoice
            label="Beskrivning hämtas från"
            value={mapping.description}
            options={[
              ['description', 'Anteckningar'],
              ['summary', 'Titel'],
              ['location', 'Plats'],
              ['none', 'Ingen'],
            ]}
            onChange={(v) => setMapping({ ...mapping, description: v as FieldSource })}
          />

          <MappingChoice
            label="Om timmar saknas i anteckningarna"
            value={mapping.timeFallback ?? 'default'}
            options={[
              ['default', `Förvald tid (${formatHoursShort(settings.defaultMinutes)})`],
              ['duration', 'Händelsens klockslag'],
            ]}
            onChange={(v) => setMapping({ ...mapping, timeFallback: v as ImportMapping['timeFallback'] })}
          />

          <div className="field-pair">
            <label className="field">
              <span className="label">Från</span>
              <input type="date" className="input" value={from} min={range.min} max={range.max} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="field">
              <span className="label">Till</span>
              <input type="date" className="input" value={to} min={range.min} max={range.max} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          <div className="input-wrap">
            <Icon name="search" size={20} className="input-icon" />
            <input
              type="search"
              className="input has-icon"
              placeholder="Filtrera, t.ex. ett ord i titeln"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Filtrera händelser"
            />
          </div>
          <div className="section-head">
            <span className="small muted">
              {visible.length} visas{dupesVisible > 0 ? ` · ${dupesVisible} finns redan i appen` : ''}
            </span>
            <span className="button-row compact">
              <button type="button" className="link-btn" onClick={() => setAll(true)}>
                Markera alla
              </button>
              <button type="button" className="link-btn" onClick={() => setAll(false)}>
                Avmarkera alla
              </button>
            </span>
          </div>

          <ul className="list import-list">
            {visible.slice(0, MAX_ROWS).map((c) => {
              const on = isSelected(c);
              const dupe = duplicateKeys.has(c.key);
              return (
                <li key={c.key}>
                  <label className={`list-item import-row${on ? '' : ' is-off'}`}>
                    <input type="checkbox" className="check" checked={on} onChange={() => toggle(c)} aria-label={`${formatDayShort(c.date)} ${c.projectName}`} />
                    <span className="list-main">
                      <span className="list-overline">{formatDayShort(c.date)}</span>
                      <span className="list-title">{c.projectName}</span>
                      {c.description && <span className="list-sub">{c.description}</span>}
                      <span className={`list-meta${c.timeSource === 'default' ? ' is-warn' : ''}`}>
                        {sourceLabel[c.timeSource]}
                        {dupe ? ' · finns redan' : ''}
                      </span>
                    </span>
                    <span className="list-hours">{formatHoursShort(c.minutes)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {visible.length > MAX_ROWS && (
            <p className="muted small center">Visar de första {MAX_ROWS}. Alla {visible.length} som är markerade importeras. Begränsa med datum eller filter för att granska resten.</p>
          )}

          <div className="import-footer">
            <button type="button" className="btn btn-primary btn-block btn-lg" disabled={busy || chosen.length === 0} onClick={() => void doImport()}>
              <Icon name="download" />
              {busy ? 'Importerar…' : `Importera ${chosen.length} (${formatHoursShort(chosenMinutes)})`}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function MappingChoice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="chips chips-wrap" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={`chip${value === v ? ' is-active' : ''}`} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
