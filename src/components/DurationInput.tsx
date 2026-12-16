import { useEffect, useRef, useState } from 'react';
import { formatHM, formatHoursNumber, parseDuration, stepMinutes } from '../lib/time';
import { Icon } from './Icon';

interface Props {
  value: number;
  onChange: (minutes: number) => void;
  id?: string;
}

/** Arbetstid med plus/minus i steg om 15 minuter. Tryck på siffran för att skriva in tiden. */
export function DurationInput({ value, onChange, id }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    }
  }, [editing]);

  const commit = () => {
    const parsed = parseDuration(text);
    if (parsed === null) {
      setInvalid(true);
      return;
    }
    onChange(parsed);
    setInvalid(false);
    setEditing(false);
  };

  return (
    <div className="duration">
      <button type="button" className="duration-btn" onClick={() => onChange(stepMinutes(value, -1))} aria-label="Minska 15 minuter" disabled={value <= 0}>
        <Icon name="minus" size={26} />
      </button>
      {editing ? (
        <div className="duration-edit">
          <input
            ref={input}
            id={id}
            className={`duration-input${invalid ? ' is-invalid' : ''}`}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={text}
            aria-label="Arbetad tid i timmar"
            onChange={(e) => {
              setText(e.target.value);
              setInvalid(false);
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              }
              if (e.key === 'Escape') setEditing(false);
            }}
          />
          <span className="duration-hint">{invalid ? 'T.ex. 7,5 eller 7:30' : 'timmar'}</span>
        </div>
      ) : (
        <button
          type="button"
          id={id}
          className="duration-value"
          onClick={() => {
            setText(formatHoursNumber(value));
            setEditing(true);
          }}
          aria-label={`Arbetad tid ${formatHM(value)}. Tryck för att skriva in.`}
        >
          <span className="duration-number">{formatHoursNumber(value)}</span>
          <span className="duration-unit">{value % 60 === 0 ? (value === 60 ? 'timme' : 'timmar') : formatHM(value)}</span>
        </button>
      )}
      <button type="button" className="duration-btn" onClick={() => onChange(stepMinutes(value, 1))} aria-label="Öka 15 minuter">
        <Icon name="plus" size={26} />
      </button>
    </div>
  );
}
