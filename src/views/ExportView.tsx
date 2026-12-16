import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import type { Report } from '../db/types';
import { buildCsv } from '../lib/csv';
import { formatKr } from '../lib/money';
import { PRESET_LABELS, presetRange, rangeLabel, type DateRange, type RangePreset } from '../lib/ranges';
import { buildReportModel, filterEntries, renderReportText, reportFileBase, type ReportOptions } from '../lib/report';
import { copyText, mailtoUrl, openUrl, shareFile, shareText, smsUrl } from '../lib/share';
import { unreportedMinutes } from '../lib/stats';
import { capitalize, formatDateCompact, formatDayLong, formatHoursShort, todayISO } from '../lib/time';
import { useStore } from '../state/store';

const PRESETS: RangePreset[] = ['today', 'yesterday', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'custom', 'all'];

export interface ExportPreset {
  projectId: string;
  nonce: number;
}

export function ExportView({ preset }: { preset: ExportPreset | null }) {
  const { entries, projects, reports, settings, actions, projectById } = useStore();
  const toast = useToast();
  const today = todayISO();
  const [rangePreset, setRangePreset] = useState<RangePreset>('thisWeek');
  const [custom, setCustom] = useState<DateRange>({ from: presetRange('thisMonth').from, to: today });
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [onlyUnreported, setOnlyUnreported] = useState(false);
  const [askMark, setAskMark] = useState(false);
  const [confirmMark, setConfirmMark] = useState(false);
  const [openReport, setOpenReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // PDF-modulen laddas i förväg så att delningsmenyn kan öppnas direkt vid tryck (krav i Safari).
  const pdfModule = useRef<typeof import('../lib/pdf') | null>(null);
  useEffect(() => {
    void import('../lib/pdf').then((m) => {
      pdfModule.current = m;
    });
  }, []);

  useEffect(() => {
    if (preset) {
      setProjectIds([preset.projectId]);
      setRangePreset('all');
      setAskMark(false);
    }
  }, [preset]);

  const range: DateRange = useMemo(() => {
    if (rangePreset === 'custom') return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
    if (rangePreset === 'all') {
      const relevant = projectIds.length ? entries.filter((e) => projectIds.includes(e.projectId)) : entries;
      if (relevant.length === 0) return { from: today, to: today };
      let from = relevant[0].date;
      let to = relevant[0].date;
      for (const e of relevant) {
        if (e.date < from) from = e.date;
        if (e.date > to) to = e.date;
      }
      return { from, to };
    }
    return presetRange(rangePreset, today);
  }, [rangePreset, custom, entries, projectIds, today]);

  const options: ReportOptions = useMemo(
    () => ({
      includeNotes: settings.exportIncludeNotes,
      includeCustomer: settings.exportIncludeCustomer,
      nameLine: settings.exportIncludeName ? [settings.userName.trim(), settings.companyName.trim()].filter(Boolean).join(' · ') : '',
    }),
    [settings],
  );

  const filter = useMemo(() => ({ range, projectIds, onlyUnreported }), [range, projectIds, onlyUnreported]);
  const model = useMemo(() => buildReportModel(entries, projects, filter, options), [entries, projects, filter, options]);
  const text = useMemo(() => renderReportText(model, options), [model, options]);
  const selected = useMemo(() => filterEntries(entries, filter), [entries, filter]);
  const unreportedInSelection = selected.filter((e) => e.reportId === null || e.changedAfterReport);
  const unreportedInSelectionMinutes = unreportedInSelection.reduce((a, e) => a + e.minutes, 0);
  const totalUnreported = unreportedMinutes(entries);

  const projectsInRange = useMemo(() => {
    const inRange = new Set(entries.filter((e) => e.date >= range.from && e.date <= range.to).map((e) => e.projectId));
    return projects
      .filter((p) => inRange.has(p.id) || projectIds.includes(p.id) || (!p.archived && rangePreset === 'all'))
      .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'sv'));
  }, [entries, projects, range, projectIds, rangePreset]);

  const toggleProject = (id: string) => setProjectIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const empty = model.entryCount === 0;
  const fileBase = reportFileBase(model);

  const after = (result: string) => {
    if (result === 'cancelled') return;
    if (unreportedInSelection.length > 0) setAskMark(true);
  };

  const run = async (key: string, fn: () => Promise<string | void>) => {
    if (empty) {
      toast({ message: 'Det finns inga registreringar i urvalet.' });
      return;
    }
    setBusy(key);
    try {
      const r = await fn();
      after(r ?? 'done');
    } catch (err) {
      console.error(err);
      toast({ message: 'Exporten misslyckades. Försök igen.', tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const actionsList: { key: string; icon: IconName; label: string; onClick: () => void }[] = [
    {
      key: 'copy',
      icon: 'copy',
      label: 'Kopiera',
      onClick: () =>
        void run('copy', async () => {
          const ok = await copyText(text);
          toast(ok ? { message: 'Rapporten kopierades.', tone: 'success' } : { message: 'Kunde inte kopiera. Markera texten och kopiera manuellt.', tone: 'error' });
          return ok ? 'copied' : 'cancelled';
        }),
    },
    {
      key: 'share',
      icon: 'share',
      label: 'Dela',
      onClick: () =>
        void run('share', async () => {
          const r = await shareText(text, model.title);
          if (r === 'copied') toast({ message: 'Delning stöds inte här – rapporten kopierades i stället.' });
          return r;
        }),
    },
    {
      key: 'mail',
      icon: 'mail',
      label: 'E-post',
      onClick: () =>
        void run('mail', async () => {
          openUrl(mailtoUrl(capitalize(model.title.toLowerCase()), text));
          return 'opened';
        }),
    },
    {
      key: 'sms',
      icon: 'message',
      label: 'SMS',
      onClick: () =>
        void run('sms', async () => {
          openUrl(smsUrl(text));
          return 'opened';
        }),
    },
    {
      key: 'pdf',
      icon: 'file',
      label: 'PDF',
      onClick: () =>
        void run('pdf', async () => {
          const mod = pdfModule.current ?? (await import('../lib/pdf'));
          const blob = mod.buildPdf(model, options);
          const r = await shareFile(blob, `${fileBase}.pdf`, model.title);
          if (r === 'downloaded') toast({ message: 'PDF:en har laddats ner.', tone: 'success' });
          return r;
        }),
    },
    {
      key: 'csv',
      icon: 'table',
      label: 'Excel (CSV)',
      onClick: () =>
        void run('csv', async () => {
          const blob = new Blob([buildCsv(model, options)], { type: 'text/csv;charset=utf-8' });
          const r = await shareFile(blob, `${fileBase}.csv`, model.title);
          if (r === 'downloaded') toast({ message: 'CSV-filen har laddats ner.', tone: 'success' });
          return r;
        }),
    },
  ];

  const markReported = async () => {
    setConfirmMark(false);
    try {
      await actions.markReported({
        entryIds: unreportedInSelection.map((e) => e.id),
        from: range.from,
        to: range.to,
        title: model.title,
        projectIds,
      });
      setAskMark(false);
      toast({ message: `${formatHoursShort(unreportedInSelectionMinutes)} markerade som rapporterade.`, tone: 'success' });
    } catch (err) {
      toast({ message: err instanceof Error ? err.message : 'Det gick inte att markera.', tone: 'error' });
    }
  };

  const sortedReports = [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="view view-export">
      <header className="view-header">
        <div>
          <h1 className="view-title">Exportera</h1>
          <p className="eyebrow">{totalUnreported > 0 ? `${formatHoursShort(totalUnreported)} ej rapporterade totalt` : 'Allt är rapporterat'}</p>
        </div>
      </header>

      <section className="card stack" aria-label="Urval">
        <div className="field">
          <span className="label">Period</span>
          <div className="chips chips-wrap" role="radiogroup" aria-label="Period">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={rangePreset === p}
                className={`chip${rangePreset === p ? ' is-active' : ''}`}
                onClick={() => {
                  setRangePreset(p);
                  setAskMark(false);
                }}
              >
                {PRESET_LABELS[p]}
              </button>
            ))}
          </div>
          {rangePreset === 'custom' && (
            <div className="field-pair">
              <label className="field">
                <span className="label">Från</span>
                <input type="date" className="input" value={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
              </label>
              <label className="field">
                <span className="label">Till</span>
                <input type="date" className="input" value={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
              </label>
            </div>
          )}
          <p className="muted small">
            {formatDateCompact(range.from)}
            {range.from !== range.to && ` – ${formatDateCompact(range.to)}`}
          </p>
        </div>

        <div className="field">
          <span className="label">Projekt</span>
          <div className="chips chips-wrap">
            <button type="button" className={`chip${projectIds.length === 0 ? ' is-active' : ''}`} aria-pressed={projectIds.length === 0} onClick={() => setProjectIds([])}>
              Alla projekt
            </button>
            {projectsInRange.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip${projectIds.includes(p.id) ? ' is-active' : ''}`}
                aria-pressed={projectIds.includes(p.id)}
                onClick={() => toggleProject(p.id)}
              >
                <span className="color-dot static" style={{ background: p.color }} aria-hidden="true" />
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <Toggle label="Endast ej rapporterade" checked={onlyUnreported} onChange={setOnlyUnreported} />
        <Toggle label="Ta med övriga anteckningar" checked={settings.exportIncludeNotes} onChange={(v) => void actions.updateSettings({ exportIncludeNotes: v })} />
        <Toggle label="Ta med kundnamn" checked={settings.exportIncludeCustomer} onChange={(v) => void actions.updateSettings({ exportIncludeCustomer: v })} />
        <Toggle
          label="Ta med mitt namn och företag"
          checked={settings.exportIncludeName}
          onChange={(v) => void actions.updateSettings({ exportIncludeName: v })}
          hint={!settings.userName && !settings.companyName ? 'Ange namn i inställningarna.' : undefined}
        />
      </section>

      <section aria-labelledby="preview-title">
        <div className="section-head">
          <h2 className="section-title" id="preview-title">
            Förhandsgranskning
          </h2>
          <span className="section-sum" data-testid="export-total">
            {model.entryCount} st · {formatHoursShort(model.totalMinutes)}
            {model.totalParkingOre > 0 && ` · ${formatKr(model.totalParkingOre)}`}
          </span>
        </div>
        <pre className="preview" data-testid="report-preview" tabIndex={0}>
          {text}
        </pre>
      </section>

      <section className="export-actions" aria-label="Exportera">
        {actionsList.map((a) => (
          <button key={a.key} type="button" className="export-btn" onClick={a.onClick} disabled={busy !== null || empty}>
            <span className="export-icon">
              <Icon name={a.icon} size={24} />
            </span>
            <span>{busy === a.key ? 'Skapar…' : a.label}</span>
          </button>
        ))}
      </section>

      {askMark && unreportedInSelection.length > 0 && (
        <div className="notice notice-info notice-col" role="status">
          <span>
            <strong>Har du skickat rapporten?</strong> Markera den som rapporterad när du vet att den har skickats.
          </span>
          <div className="button-row">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setConfirmMark(true)}>
              Markera som rapporterad
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskMark(false)}>
              Inte än
            </button>
          </div>
        </div>
      )}

      <section className="card stack">
        <div className="section-head">
          <h2 className="section-title">Rapporteringsstatus</h2>
        </div>
        <p className="muted small">
          {unreportedInSelection.length > 0
            ? `${unreportedInSelection.length} av ${selected.length} registreringar i urvalet (${formatHoursShort(unreportedInSelectionMinutes)}) är inte markerade som rapporterade.`
            : selected.length > 0
              ? 'Alla registreringar i urvalet är markerade som rapporterade.'
              : 'Inga registreringar i urvalet.'}
        </p>
        <button type="button" className="btn btn-secondary btn-block" disabled={unreportedInSelection.length === 0} onClick={() => setConfirmMark(true)}>
          <Icon name="check" /> Markera som rapporterat
        </button>
      </section>

      <section aria-labelledby="history-title">
        <div className="section-head">
          <h2 className="section-title" id="history-title">
            Rapporteringshistorik
          </h2>
        </div>
        {sortedReports.length === 0 ? (
          <p className="empty">Inga markerade rapporteringsperioder ännu.</p>
        ) : (
          <ul className="list">
            {sortedReports.map((r) => (
              <li key={r.id}>
                <button type="button" className="list-item list-btn" onClick={() => setOpenReport(r)}>
                  <span className="color-bar" style={{ background: 'var(--accent)' }} />
                  <span className="list-main">
                    <span className="list-title">{capitalize(r.title.replace('TIDRAPPORT – ', '').toLowerCase())}</span>
                    <span className="list-sub">
                      Markerad {formatDayLong(r.createdAt.slice(0, 10))} · {r.entryIds.length} registreringar
                      {r.projectIds.length ? ` · ${r.projectIds.map((id) => projectById.get(id)?.name).filter(Boolean).join(', ')}` : ''}
                    </span>
                  </span>
                  <span className="list-hours">{formatHoursShort(r.totalMinutes)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmSheet
        open={confirmMark}
        title="Markera som rapporterad"
        message={
          <p>
            {unreportedInSelection.length} registreringar ({formatHoursShort(unreportedInSelectionMinutes)}) för {rangeLabel(range).toLowerCase()} markeras som rapporterade.
            Du kan ångra detta i rapporteringshistoriken.
          </p>
        }
        confirmLabel="Markera som rapporterad"
        onCancel={() => setConfirmMark(false)}
        onConfirm={() => void markReported()}
      />
      <ReportSheet report={openReport} onClose={() => setOpenReport(null)} />
    </div>
  );
}

function ReportSheet({ report, onClose }: { report: Report | null; onClose: () => void }) {
  const { entries, actions } = useStore();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  if (!report) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const items = entries.filter((e) => e.reportId === report.id);
  const changed = items.filter((e) => e.changedAfterReport);
  return (
    <Sheet open={!!report} onClose={onClose} title="Rapporteringsperiod">
      <div className="stack">
        <p>
          <strong>{capitalize(report.title.replace('TIDRAPPORT – ', '').toLowerCase())}</strong>
        </p>
        <p className="muted">
          Markerad som rapporterad {formatDayLong(report.createdAt.slice(0, 10))} kl. {new Date(report.createdAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}.
        </p>
        <p>
          {report.entryIds.length} registreringar · {formatHoursShort(report.totalMinutes)}
        </p>
        {changed.length > 0 && (
          <p className="notice notice-warn">
            <Icon name="warning" size={18} /> {changed.length} registreringar har ändrats efter rapporteringen och räknas som ej rapporterade.
          </p>
        )}
        <button type="button" className="btn btn-block btn-ghost btn-danger-text" onClick={() => setConfirm(true)}>
          <Icon name="undo" /> Ångra markeringen
        </button>
      </div>
      <ConfirmSheet
        open={confirm}
        title="Ångra markering?"
        message="Registreringarna i perioden markeras som ej rapporterade igen."
        confirmLabel="Ångra markering"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void actions.undoReport(report.id).then(() => {
            onClose();
            toast({ message: 'Markeringen ångrades.' });
          });
        }}
      />
    </Sheet>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="toggle-row">
      <span className="toggle-text">
        <span>{label}</span>
        {hint && <span className="muted small">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
