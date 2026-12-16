import { useMemo, useState } from 'react';
import { EntryList } from '../components/EntryList';
import { Icon } from '../components/Icon';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { PROJECT_COLORS, type Project } from '../db/types';
import { isUnreported } from '../lib/report';
import { projectStats } from '../lib/stats';
import { capitalize, formatDateCompact, formatHoursShort, formatMonthYear } from '../lib/time';
import { useStore } from '../state/store';

export function ProjectsView({ onExportProject }: { onExportProject: (projectId: string) => void }) {
  const { projects, entries } = useStore();
  const [showArchived, setShowArchived] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const stats = useMemo(() => projectStats(entries), [entries]);

  const sorted = useMemo(
    () =>
      [...projects].sort(
        (a, b) => (b.lastUsedAt ?? b.createdAt).localeCompare(a.lastUsedAt ?? a.createdAt) || a.name.localeCompare(b.name, 'sv'),
      ),
    [projects],
  );
  const active = sorted.filter((p) => !p.archived);
  const archived = sorted.filter((p) => p.archived);
  const totalActive = active.reduce((a, p) => a + (stats.get(p.id)?.minutes ?? 0), 0);

  const row = (p: Project) => {
    const s = stats.get(p.id);
    return (
      <li key={p.id}>
        <button type="button" className="list-item list-btn" onClick={() => setOpenId(p.id)}>
          <span className="color-bar" style={{ background: p.color }} />
          <span className="list-main">
            <span className="list-title">{p.name}</span>
            <span className="list-sub">
              {[p.customer, p.address].filter(Boolean).join(' · ') || (s ? `${s.count} registreringar` : 'Inga registreringar ännu')}
            </span>
          </span>
          <span className="list-hours">{formatHoursShort(s?.minutes ?? 0)}</span>
          <Icon name="chevronRight" size={18} className="list-chevron" />
        </button>
      </li>
    );
  };

  return (
    <div className="view view-projects">
      <header className="view-header">
        <div>
          <h1 className="view-title">Projekt</h1>
          <p className="eyebrow">
            {active.length} aktiva · {formatHoursShort(totalActive)} totalt
          </p>
        </div>
        <button type="button" className="icon-btn icon-btn-lg icon-btn-accent" onClick={() => setCreating(true)} aria-label="Nytt projekt">
          <Icon name="plus" size={26} />
        </button>
      </header>

      {active.length === 0 ? (
        <div className="empty-state">
          <Icon name="folder" size={40} />
          <p>Inga aktiva projekt. Projekt skapas automatiskt när du registrerar arbete, eller med plusknappen.</p>
        </div>
      ) : (
        <ul className="list">{active.map(row)}</ul>
      )}

      {archived.length > 0 && (
        <section>
          <button type="button" className="disclosure" onClick={() => setShowArchived(!showArchived)} aria-expanded={showArchived}>
            <Icon name="archive" size={18} />
            Arkiverade projekt ({archived.length})
            <Icon name="chevronRight" size={18} className={`disclosure-chev${showArchived ? ' is-open' : ''}`} />
          </button>
          {showArchived && <ul className="list list-muted">{archived.map(row)}</ul>}
        </section>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Nytt projekt" size="full">
        {creating && <ProjectForm onDone={() => setCreating(false)} />}
      </Sheet>
      <ProjectDetailSheet projectId={openId} onClose={() => setOpenId(null)} onExport={onExportProject} />
    </div>
  );
}

function ProjectForm({ project, onDone }: { project?: Project; onDone: (p: Project) => void }) {
  const { actions, projects } = useStore();
  const toast = useToast();
  const [name, setName] = useState(project?.name ?? '');
  const [customer, setCustomer] = useState(project?.customer ?? '');
  const [address, setAddress] = useState(project?.address ?? '');
  const [notes, setNotes] = useState(project?.notes ?? '');
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[projects.length % PROJECT_COLORS.length]);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    try {
      const saved = await actions.saveProject({ id: project?.id, name, customer, address, notes, color });
      toast({ message: project ? 'Projektet sparades.' : 'Projektet skapades.', tone: 'success' });
      onDone(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Det gick inte att spara.');
    }
  };

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <label className="field">
        <span className="label">Projektnamn</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="words" required placeholder="T.ex. Villa Andersson" />
      </label>
      <label className="field">
        <span className="label">Kund (valfritt)</span>
        <input className="input" value={customer} onChange={(e) => setCustomer(e.target.value)} autoCapitalize="words" autoComplete="off" />
      </label>
      <label className="field">
        <span className="label">Adress (valfritt)</span>
        <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" />
      </label>
      <label className="field">
        <span className="label">Anteckningar (valfritt)</span>
        <textarea className="input textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} autoCapitalize="sentences" />
      </label>
      <fieldset className="field">
        <legend className="label">Färg</legend>
        <div className="swatches">
          {PROJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`swatch${c === color ? ' is-active' : ''}`}
              style={{ background: c }}
              aria-label={`Välj färg ${c}`}
              aria-pressed={c === color}
              onClick={() => setColor(c)}
            >
              {c === color && <Icon name="check" size={18} />}
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block btn-lg">
        <Icon name="check" /> {project ? 'Spara projekt' : 'Skapa projekt'}
      </button>
    </form>
  );
}

function ProjectDetailSheet({ projectId, onClose, onExport }: { projectId: string | null; onClose: () => void; onExport: (id: string) => void }) {
  const { projectById, entries, actions } = useStore();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lastId, setLastId] = useState(projectId);
  if (projectId && projectId !== lastId) {
    setLastId(projectId);
    setEditing(false);
  }
  const project = projectById.get(projectId ?? lastId ?? '');

  const projectEntries = useMemo(
    () => (project ? entries.filter((e) => e.projectId === project.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)) : []),
    [entries, project],
  );
  const byMonth = useMemo(() => {
    const groups: { month: string; items: typeof projectEntries; minutes: number }[] = [];
    for (const e of projectEntries) {
      const m = e.date.slice(0, 7);
      const last = groups[groups.length - 1];
      if (last && last.month === m) {
        last.items.push(e);
        last.minutes += e.minutes;
      } else groups.push({ month: m, items: [e], minutes: e.minutes });
    }
    return groups;
  }, [projectEntries]);

  const total = projectEntries.reduce((a, e) => a + e.minutes, 0);
  const unreported = projectEntries.filter(isUnreported).reduce((a, e) => a + e.minutes, 0);
  const first = projectEntries[projectEntries.length - 1]?.date;
  const last = projectEntries[0]?.date;

  return (
    <Sheet
      open={!!projectId && !!project}
      onClose={onClose}
      title={editing ? 'Redigera projekt' : project?.name ?? 'Projekt'}
      size="full"
      action={
        !editing && project ? (
          <button type="button" className="text-btn" onClick={() => setEditing(true)}>
            Redigera
          </button>
        ) : null
      }
    >
      {project &&
        (editing ? (
          <ProjectForm project={project} onDone={() => setEditing(false)} />
        ) : (
          <div className="stack">
            {(project.archived || project.customer || project.address || project.notes) && (
            <div className="project-hero" style={{ ['--project-color' as string]: project.color }}>
              <span className="project-hero-dot" />
              <div>
                {project.archived && <span className="badge">Arkiverat</span>}
                {project.customer && (
                  <p>
                    <Icon name="user" size={16} /> {project.customer}
                  </p>
                )}
                {project.address && (
                  <p>
                    <Icon name="pin" size={16} /> {project.address}
                  </p>
                )}
                {project.notes && <p className="muted pre">{project.notes}</p>}
              </div>
            </div>
            )}

            <div className="stats stats-3">
              <div className="stat stat-primary">
                <span className="stat-label">Totalt</span>
                <span className="stat-value">{formatHoursShort(total)}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Antal</span>
                <span className="stat-value">{projectEntries.length}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Ej rapporterat</span>
                <span className="stat-value">{formatHoursShort(unreported)}</span>
              </div>
            </div>
            {first && last && (
              <p className="muted small">
                Från {formatDateCompact(first)} till {formatDateCompact(last)}
              </p>
            )}

            <div className="button-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onClose();
                  onExport(project.id);
                }}
              >
                <Icon name="share" size={20} /> Exportera
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  void actions.setProjectArchived(project.id, !project.archived).then(() =>
                    toast({
                      message: project.archived ? 'Projektet är aktivt igen.' : 'Projektet arkiverades. Historiken finns kvar.',
                      tone: 'success',
                    }),
                  );
                }}
              >
                <Icon name="archive" size={20} /> {project.archived ? 'Återaktivera' : 'Avsluta'}
              </button>
            </div>

            {byMonth.map((g) => (
              <section key={g.month}>
                <div className="section-head">
                  <h3 className="section-title">{capitalize(formatMonthYear(`${g.month}-01`))}</h3>
                  <span className="section-sum">{formatHoursShort(g.minutes)}</span>
                </div>
                <EntryList entries={g.items} showDate />
              </section>
            ))}
            {projectEntries.length === 0 && (
              <>
                <p className="empty">Inga registreringar på projektet.</p>
                <button type="button" className="btn btn-block btn-ghost btn-danger-text" onClick={() => setConfirmDelete(true)}>
                  <Icon name="trash" /> Radera projekt
                </button>
              </>
            )}
          </div>
        ))}
      <ConfirmSheet
        open={confirmDelete}
        title="Radera projekt?"
        message="Projektet har inga registreringar och tas bort permanent."
        confirmLabel="Radera"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (!project) return;
          void actions
            .deleteProject(project.id)
            .then(() => {
              onClose();
              toast({ message: 'Projektet raderades.' });
            })
            .catch((err: unknown) => toast({ message: err instanceof Error ? err.message : 'Det gick inte att radera.', tone: 'error' }));
        }}
      />
    </Sheet>
  );
}
