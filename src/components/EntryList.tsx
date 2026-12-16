import { useCallback, useState } from 'react';
import type { Entry } from '../db/types';
import { formatKr } from '../lib/money';
import { formatDayShort, formatHoursShort } from '../lib/time';
import { useStore } from '../state/store';
import { EntryForm } from './EntryForm';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { useToast } from './Toast';

/** Radera med möjlighet att ångra. */
export function useDeleteEntry() {
  const { actions } = useStore();
  const toast = useToast();
  return useCallback(
    async (entry: Entry) => {
      try {
        const removed = await actions.deleteEntry(entry.id);
        if (!removed) return;
        toast({
          message: 'Registreringen raderades.',
          actionLabel: 'Ångra',
          onAction: () => {
            void actions.restoreEntry(removed).then(() => toast({ message: 'Registreringen återställdes.', tone: 'success' }));
          },
        });
      } catch {
        toast({ message: 'Det gick inte att radera.', tone: 'error' });
      }
    },
    [actions, toast],
  );
}

export function ReportBadge({ entry }: { entry: Entry }) {
  if (!entry.reportId) return null;
  if (entry.changedAfterReport)
    return (
      <span className="badge badge-warn" title="Ändrad efter att den rapporterats">
        <Icon name="warning" size={13} /> Ändrad efter rapport
      </span>
    );
  return (
    <span className="badge badge-ok" title="Rapporterad">
      <Icon name="check" size={13} /> Rapporterad
    </span>
  );
}

export function EntryRow({ entry, showDate, onOpen }: { entry: Entry; showDate?: boolean; onOpen: (e: Entry) => void }) {
  const { projectById } = useStore();
  const project = projectById.get(entry.projectId);
  return (
    <li>
      <button type="button" className="list-item list-btn entry-row" onClick={() => onOpen(entry)}>
        <span className="color-bar" style={{ background: project?.color ?? 'var(--muted)' }} />
        <span className="list-main">
          {showDate && <span className="list-overline">{formatDayShort(entry.date)}</span>}
          <span className="list-title">{project?.name ?? 'Okänt projekt'}</span>
          {entry.description && <span className="list-sub">{entry.description}</span>}
          {entry.note && <span className="list-note">{entry.note}</span>}
          {entry.parkingOre > 0 && <span className="list-meta">Parkering {formatKr(entry.parkingOre)}</span>}
          <ReportBadge entry={entry} />
        </span>
        <span className="list-hours">{formatHoursShort(entry.minutes)}</span>
      </button>
    </li>
  );
}

/** Lista med registreringar som öppnar redigering vid tryck. */
export function EntryList({ entries, showDate, empty }: { entries: Entry[]; showDate?: boolean; empty?: string }) {
  const [editing, setEditing] = useState<Entry | null>(null);
  const remove = useDeleteEntry();
  const toast = useToast();
  return (
    <>
      {entries.length === 0 ? (
        empty ? <p className="empty">{empty}</p> : null
      ) : (
        <ul className="list">
          {entries.map((e) => (
            <EntryRow key={e.id} entry={e} showDate={showDate} onOpen={setEditing} />
          ))}
        </ul>
      )}
      <EditEntrySheet
        entry={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          toast({ message: 'Ändringarna sparades.', tone: 'success' });
        }}
        onDelete={(e) => {
          setEditing(null);
          void remove(e);
        }}
      />
    </>
  );
}

export function EditEntrySheet({
  entry,
  onClose,
  onSaved,
  onDelete,
}: {
  entry: Entry | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (e: Entry) => void;
}) {
  const [last, setLast] = useState<Entry | null>(entry);
  if (entry && entry !== last) setLast(entry);
  const shown = entry ?? last;
  return (
    <Sheet open={!!entry} onClose={onClose} title="Redigera registrering" size="full">
      {shown && (
        <>
          {shown.reportId && (
            <p className="notice notice-info">
              <Icon name="info" size={18} />
              {shown.changedAfterReport
                ? 'Registreringen har ändrats efter att den rapporterades.'
                : 'Registreringen är rapporterad. Om du ändrar den markeras den som ändrad efter rapport.'}
            </p>
          )}
          <EntryForm key={shown.id} entry={shown} draftKey={`edit:${shown.id}`} onSaved={onSaved} onDelete={onDelete} />
        </>
      )}
    </Sheet>
  );
}
