import { useEffect, useMemo, useState } from 'react';
import type { Entry } from '../db/types';
import { formatKrNumber, parseKr } from '../lib/money';
import { previousEntryDay, recentProjects } from '../lib/stats';
import { addDays, capitalize, formatDayLong, formatHoursShort, todayISO, type ISODate } from '../lib/time';
import { useStore } from '../state/store';
import { useDraft } from '../state/useDraft';
import { DurationInput } from './DurationInput';
import { Icon } from './Icon';
import { ProjectPicker } from './ProjectPicker';
import { Sheet } from './Sheet';
import { useToast } from './Toast';

interface FormValue {
  date: ISODate;
  projectName: string;
  description: string;
  minutes: number;
  note: string;
  showNote: boolean;
  /** Parkeringskostnad som text, t.ex. "45" eller "45,50". */
  parking: string;
  showParking: boolean;
}

interface Props {
  /** Registrering som redigeras. Utelämnas för ny registrering. */
  entry?: Entry;
  /** Förvalt datum för ny registrering. */
  date?: ISODate;
  draftKey: string;
  onSaved?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
  /** Visa kompakt (snabbregistrering på startsidan). */
  compact?: boolean;
}

export function EntryForm({ entry, date, draftKey, onSaved, onDelete, compact }: Props) {
  const { entries, projects, settings, projectById, actions } = useStore();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  const suggestedMinutes = (d: ISODate) => {
    const already = entries.filter((e) => e.date === d && e.id !== entry?.id).reduce((a, e) => a + e.minutes, 0);
    const rest = settings.defaultMinutes - already;
    return rest >= 15 ? rest : settings.defaultMinutes;
  };

  const initial = (): FormValue => {
    if (entry) {
      return {
        date: entry.date,
        projectName: projectById.get(entry.projectId)?.name ?? '',
        description: entry.description,
        minutes: entry.minutes,
        note: entry.note,
        showNote: !!entry.note,
        parking: entry.parkingOre > 0 ? formatKrNumber(entry.parkingOre) : '',
        showParking: entry.parkingOre > 0,
      };
    }
    const d = date ?? todayISO();
    return {
      date: d,
      projectName: recentProjects(projects, 1)[0]?.name ?? '',
      description: '',
      minutes: suggestedMinutes(d),
      note: '',
      showNote: false,
      parking: '',
      showParking: false,
    };
  };

  const { value: v, update, clear, loaded } = useDraft<FormValue>(draftKey, initial);

  // Ett gammalt, tomt utkast ska inte låsa datumet till en tidigare dag.
  useEffect(() => {
    if (!loaded || entry || date) return;
    const t = todayISO();
    if (v.date < t && !v.description.trim() && !v.note.trim()) update({ date: t, minutes: suggestedMinutes(t) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const prevDay = useMemo(() => (entry ? null : previousEntryDay(entries, v.date)), [entries, v.date, entry]);
  const prevEntries = useMemo(
    () => (prevDay ? entries.filter((e) => e.date === prevDay).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []),
    [entries, prevDay],
  );

  const today = todayISO();
  const dateLabel =
    v.date === today ? `Idag, ${formatDayLong(v.date, false)}` : v.date === addDays(today, -1) ? `Igår, ${formatDayLong(v.date, false)}` : capitalize(formatDayLong(v.date));

  const submit = async () => {
    setError(null);
    if (!v.projectName.trim()) {
      setError('Ange arbetsplats eller projekt.');
      return;
    }
    if (v.minutes <= 0) {
      setError('Ange arbetad tid.');
      return;
    }
    const parkingOre = parseKr(v.parking ?? '');
    if (parkingOre === null) {
      setError('Ange parkeringskostnaden i kronor, t.ex. 45 eller 45,50.');
      return;
    }
    setSaving(true);
    try {
      const input = { date: v.date, projectName: v.projectName, description: v.description, minutes: v.minutes, note: v.note, parkingOre };
      const saved = entry ? await actions.updateEntry(entry.id, input) : await actions.addEntry(input);
      if (entry) {
        clear();
      } else {
        // Nästa förslag: återstående tid för dagen, så att flera arbetsplatser samma dag går snabbt.
        const used = entries.filter((e) => e.date === v.date).reduce((a, e) => a + e.minutes, 0) + saved.minutes;
        const rest = settings.defaultMinutes - used;
        clear({ ...v, description: '', note: '', showNote: false, parking: '', showParking: false, minutes: rest >= 15 ? rest : settings.defaultMinutes });
      }
      onSaved?.(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Det gick inte att spara.');
    } finally {
      setSaving(false);
    }
  };

  const fillFrom = (e: Entry) => {
    update({
      projectName: projectById.get(e.projectId)?.name ?? '',
      description: e.description,
      minutes: e.minutes,
      note: e.note,
      showNote: !!e.note,
      parking: e.parkingOre > 0 ? formatKrNumber(e.parkingOre) : '',
      showParking: e.parkingOre > 0,
    });
    setCopyOpen(false);
  };

  const copyPrevious = () => {
    if (!prevDay || prevEntries.length === 0) {
      toast({ message: 'Det finns ingen tidigare registrering att kopiera.' });
      return;
    }
    if (prevEntries.length === 1) {
      fillFrom(prevEntries[0]);
      toast({ message: `Kopierade från ${formatDayLong(prevDay, false)}.` });
    } else {
      setCopyOpen(true);
    }
  };

  const copyAll = async () => {
    try {
      await actions.addEntries(
        prevEntries.map((e) => ({
          date: v.date,
          projectId: e.projectId,
          description: e.description,
          minutes: e.minutes,
          note: e.note,
          parkingOre: e.parkingOre,
        })),
      );
      setCopyOpen(false);
      toast({ message: `${prevEntries.length} registreringar kopierade.`, tone: 'success' });
    } catch (err) {
      toast({ message: err instanceof Error ? err.message : 'Kopieringen misslyckades.', tone: 'error' });
    }
  };

  const idp = draftKey.replace(/[^a-z0-9]/gi, '');

  return (
    <form
      className={`entry-form${compact ? ' is-compact' : ''}${loaded ? '' : ' is-loading'}`}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
    >
      <div className="field">
        <div className="field-row">
          <label className="label" htmlFor={`${idp}-date`}>
            Datum
          </label>
          {!entry && (
            <button type="button" className="link-btn" onClick={copyPrevious}>
              <Icon name="copy" size={16} /> Kopiera föregående dag
            </button>
          )}
        </div>
        <div className="date-field">
          <span className="date-display">{dateLabel}</span>
          <input
            id={`${idp}-date`}
            type="date"
            className="date-native"
            value={v.date}
            required
            onChange={(e) => {
              const d = e.target.value || today;
              update(entry ? { date: d } : { date: d, minutes: suggestedMinutes(d) });
            }}
            aria-label="Datum"
          />
          <Icon name="calendar" size={20} className="date-icon" />
        </div>
      </div>

      <div className="field">
        <label className="label" htmlFor={`${idp}-project`}>
          Arbetsplats eller projekt
        </label>
        <ProjectPicker id={`${idp}-project`} projects={projects} value={v.projectName} onChange={(name) => update({ projectName: name })} />
      </div>

      <div className="field">
        <label className="label" htmlFor={`${idp}-desc`}>
          Utfört arbete
        </label>
        <textarea
          id={`${idp}-desc`}
          className="input textarea"
          rows={compact ? 2 : 3}
          value={v.description}
          placeholder="Beskriv vad du gjort – tryck på mikrofonen för att diktera"
          autoCapitalize="sentences"
          autoCorrect="on"
          spellCheck
          enterKeyHint="done"
          onChange={(e) => update({ description: e.target.value })}
        />
      </div>

      <div className="field">
        <span className="label" id={`${idp}-dur-label`}>
          Arbetad tid
        </span>
        <DurationInput id={`${idp}-dur`} value={v.minutes} onChange={(m) => update({ minutes: m })} />
      </div>

      {v.showParking && (
        <div className="field">
          <label className="label" htmlFor={`${idp}-parking`}>
            Parkering
          </label>
          <div className="input-wrap">
            <input
              id={`${idp}-parking`}
              className="input has-suffix"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="0"
              value={v.parking}
              onChange={(e) => update({ parking: e.target.value })}
            />
            <span className="input-suffix">kr</span>
          </div>
        </div>
      )}

      {v.showNote && (
        <div className="field">
          <label className="label" htmlFor={`${idp}-note`}>
            Övrig anteckning
          </label>
          <textarea
            id={`${idp}-note`}
            className="input textarea"
            rows={2}
            value={v.note}
            placeholder="T.ex. material, körning eller övrigt"
            autoCapitalize="sentences"
            spellCheck
            onChange={(e) => update({ note: e.target.value })}
          />
        </div>
      )}

      {(!v.showParking || !v.showNote) && (
        <div className="add-row">
          {!v.showParking && (
            <button type="button" className="link-btn" onClick={() => update({ showParking: true })}>
              <Icon name="plus" size={16} /> Parkering
            </button>
          )}
          {!v.showNote && (
            <button type="button" className="link-btn" onClick={() => update({ showNote: true })}>
              <Icon name="plus" size={16} /> Anteckning
            </button>
          )}
        </div>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={saving}>
        <Icon name="check" />
        {entry ? 'Spara ändringar' : 'Spara registrering'}
      </button>
      {entry && onDelete && (
        <button type="button" className="btn btn-block btn-ghost btn-danger-text" onClick={() => onDelete(entry)}>
          <Icon name="trash" /> Radera registrering
        </button>
      )}

      <Sheet open={copyOpen} onClose={() => setCopyOpen(false)} title="Kopiera föregående dag">
        {prevDay && (
          <div className="copy-list">
            <p className="muted">{capitalize(formatDayLong(prevDay))}. Välj en registrering att utgå från, eller kopiera alla direkt.</p>
            {prevEntries.map((e) => (
              <button key={e.id} type="button" className="list-item list-btn" onClick={() => fillFrom(e)}>
                <span className="color-bar" style={{ background: projectById.get(e.projectId)?.color }} />
                <span className="list-main">
                  <span className="list-title">{projectById.get(e.projectId)?.name}</span>
                  <span className="list-sub">{e.description || 'Ingen beskrivning'}</span>
                </span>
                <span className="list-hours">{formatHoursShort(e.minutes)}</span>
              </button>
            ))}
            <button type="button" className="btn btn-primary btn-block" onClick={() => void copyAll()}>
              <Icon name="copy" /> Kopiera alla till {v.date === today ? 'idag' : formatDayLong(v.date, false)}
            </button>
          </div>
        )}
      </Sheet>
    </form>
  );
}
