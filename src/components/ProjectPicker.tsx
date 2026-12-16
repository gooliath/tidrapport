import { useMemo, useState } from 'react';
import type { Project } from '../db/types';
import { recentProjects } from '../lib/stats';

interface Props {
  projects: Project[];
  value: string;
  onChange: (name: string) => void;
  id?: string;
}

const norm = (s: string) => s.trim().toLocaleLowerCase('sv-SE');

/** Arbetsplats/projekt: snabbval bland senast använda och förslag medan man skriver. */
export function ProjectPicker({ projects, value, onChange, id }: Props) {
  const [focused, setFocused] = useState(false);
  const recent = useMemo(() => recentProjects(projects, 6), [projects]);
  const match = projects.find((p) => norm(p.name) === norm(value));
  const suggestions = useMemo(() => {
    const q = norm(value);
    if (!q || match) return [];
    return projects
      .filter((p) => norm(p.name).includes(q) || norm(p.customer).includes(q) || norm(p.address).includes(q))
      .sort((a, b) => Number(a.archived) - Number(b.archived) || (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''))
      .slice(0, 5);
  }, [projects, value, match]);

  return (
    <div className="picker">
      <div className="input-wrap">
        {match && <span className="color-dot" style={{ background: match.color }} aria-hidden="true" />}
        <input
          id={id}
          className={`input${match ? ' has-dot' : ''}`}
          value={value}
          placeholder="T.ex. Villa Andersson"
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="next"
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 150)}
        />
      </div>
      {focused && suggestions.length > 0 && (
        <ul className="suggestions" role="listbox" aria-label="Förslag">
          {suggestions.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected="false"
                className="suggestion"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(p.name);
                  setFocused(false);
                }}
              >
                <span className="color-dot static" style={{ background: p.color }} aria-hidden="true" />
                <span className="suggestion-name">{p.name}</span>
                {p.customer && <span className="suggestion-meta">{p.customer}</span>}
                {p.archived && <span className="suggestion-meta">Arkiverat</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {recent.length > 0 && (
        <div className="chips" aria-label="Senast använda">
          {recent.map((p) => {
            const active = match?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onChange(p.name)}
              >
                <span className="color-dot static" style={{ background: p.color }} aria-hidden="true" />
                {p.name}
              </button>
            );
          })}
        </div>
      )}
      {value.trim() && !match && <p className="field-hint">Nytt projekt skapas: “{value.trim()}”</p>}
    </div>
  );
}
