/**
 * Läser kalenderfiler (iCalendar/.ics, RFC 5545) helt lokalt och omvandlar händelser
 * till förslag på registreringar. Stöder radvikning, tecken-escapes, heldagshändelser,
 * UTC- och lokala tider samt vanliga upprepningar (RRULE med EXDATE).
 */
import { addDays, isoWeekday, toISODate, type ISODate } from './time';

export interface IcsEvent {
  uid: string;
  summary: string;
  description: string;
  location: string;
  /** Start som lokal tid. */
  start: Date;
  end: Date;
  allDay: boolean;
  /** Unik nyckel per förekomst (uid + startdatum för upprepningar). */
  key: string;
}

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function parseLine(line: string): Prop | null {
  // NAMN;PARAM=VÄRDE;PARAM="VÄRDE":värde  (kolon inom citattecken ignoreras)
  let inQuote = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuote = !inQuote;
    else if (c === ':' && !inQuote) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const parts = head.split(';');
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: parts[0].toUpperCase(), params, value };
}

export function unescapeText(v: string): string {
  return v.replace(/\\[nN]/g, '\n').replace(/\\([,;\\])/g, '$1').trim();
}

/** Tolkar DATE eller DATE-TIME. Tider med Z blir lokala; tider med TZID eller utan zon tolkas som lokal väggklocka. */
export function parseIcsDate(value: string, params: Record<string, string> = {}): { date: Date; allDay: boolean } | null {
  const v = value.trim();
  let m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m || params.VALUE === 'DATE') {
    m = m ?? v.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!m) return null;
    return { date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0), allDay: true };
  }
  m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const date = z
    ? new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0)))
    : new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0));
  return { date, allDay: false };
}

/** ISO 8601-varaktighet, t.ex. PT8H, PT7H30M, P1D. Returnerar minuter. */
export function parseIcsDuration(v: string): number | null {
  const m = v.trim().match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const [, sign, w, d, h, mi] = m;
  const total = Number(w ?? 0) * 7 * 1440 + Number(d ?? 0) * 1440 + Number(h ?? 0) * 60 + Number(mi ?? 0);
  return sign === '-' ? -total : total;
}

const DAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

interface RawEvent {
  uid: string;
  summary: string;
  description: string;
  location: string;
  start: Date;
  end: Date;
  allDay: boolean;
  rrule: string | null;
  exdates: Set<string>;
  recurrenceId: string | null;
  cancelled: boolean;
}

function withTimeOf(date: Date, time: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.getHours(), time.getMinutes(), time.getSeconds());
}

/** Expanderar enkla upprepningar (DAILY/WEEKLY/MONTHLY) till förekomster inom en gräns. */
function expand(ev: RawEvent, limitTo: Date): Date[] {
  if (!ev.rrule) return [ev.start];
  const rule: Record<string, string> = {};
  for (const part of ev.rrule.split(';')) {
    const [k, val] = part.split('=');
    if (k && val) rule[k.toUpperCase()] = val;
  }
  const freq = rule.FREQ;
  const interval = Math.max(1, Number(rule.INTERVAL ?? 1));
  const count = rule.COUNT ? Number(rule.COUNT) : Infinity;
  const until = rule.UNTIL ? parseIcsDate(rule.UNTIL)?.date ?? limitTo : limitTo;
  const stop = until < limitTo ? until : limitTo;
  const byDay = rule.BYDAY ? rule.BYDAY.split(',').map((d) => DAY_CODES.indexOf(d.slice(-2))).filter((i) => i >= 0) : null;
  const out: Date[] = [];
  const startISO = toISODate(ev.start);
  const MAX = 2000;

  if (freq === 'DAILY') {
    for (let i = 0; out.length < count && out.length < MAX; i += interval) {
      const d = withTimeOf(new Date(ev.start.getFullYear(), ev.start.getMonth(), ev.start.getDate() + i), ev.start);
      if (d > stop) break;
      if (!byDay || byDay.includes(isoWeekday(toISODate(d)) - 1)) out.push(d);
    }
  } else if (freq === 'WEEKLY') {
    const days = byDay ?? [isoWeekday(startISO) - 1];
    const weekStart = addDays(startISO, 1 - isoWeekday(startISO));
    for (let w = 0; out.length < count && out.length < MAX; w += interval) {
      const monday = addDays(weekStart, w * 7);
      let passed = false;
      for (const di of [...days].sort((a, b) => a - b)) {
        const iso = addDays(monday, di);
        if (iso < startISO) continue;
        const [y, mo, d] = iso.split('-').map(Number);
        const occ = withTimeOf(new Date(y, mo - 1, d), ev.start);
        if (occ > stop) {
          passed = true;
          break;
        }
        out.push(occ);
        if (out.length >= count) break;
      }
      if (passed) break;
    }
  } else if (freq === 'MONTHLY') {
    for (let i = 0; out.length < count && out.length < MAX; i += interval) {
      const d = withTimeOf(new Date(ev.start.getFullYear(), ev.start.getMonth() + i, ev.start.getDate()), ev.start);
      if (d > stop) break;
      if (d.getDate() === ev.start.getDate()) out.push(d);
    }
  } else {
    out.push(ev.start);
  }
  return out;
}

export function parseIcs(text: string, opts: { until?: Date } = {}): IcsEvent[] {
  const lines = unfold(text);
  if (!lines.some((l) => l.toUpperCase().startsWith('BEGIN:VCALENDAR'))) throw new Error('Filen är inte en kalenderfil (.ics).');
  const raw: RawEvent[] = [];
  let cur: Partial<RawEvent> & { durationMin?: number } | null = null;
  let depth = 0; // ignorera VALARM m.m. inne i VEVENT
  for (const line of lines) {
    const up = line.toUpperCase();
    if (up === 'BEGIN:VEVENT') {
      cur = { uid: '', summary: '', description: '', location: '', rrule: null, exdates: new Set(), recurrenceId: null, cancelled: false };
      depth = 0;
      continue;
    }
    if (!cur) continue;
    if (up.startsWith('BEGIN:')) {
      depth++;
      continue;
    }
    if (up === 'END:VEVENT') {
      if (cur.start) {
        let end = cur.end;
        if (!end && cur.durationMin !== undefined) end = new Date(cur.start.getTime() + cur.durationMin * 60000);
        if (!end) end = cur.allDay ? new Date(cur.start.getFullYear(), cur.start.getMonth(), cur.start.getDate() + 1) : cur.start;
        raw.push({ ...(cur as RawEvent), end });
      }
      cur = null;
      continue;
    }
    if (up.startsWith('END:')) {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth > 0) continue;
    const p = parseLine(line);
    if (!p) continue;
    switch (p.name) {
      case 'UID':
        cur.uid = p.value.trim();
        break;
      case 'SUMMARY':
        cur.summary = unescapeText(p.value);
        break;
      case 'DESCRIPTION':
        cur.description = unescapeText(p.value);
        break;
      case 'LOCATION':
        cur.location = unescapeText(p.value);
        break;
      case 'DTSTART': {
        const d = parseIcsDate(p.value, p.params);
        if (d) {
          cur.start = d.date;
          cur.allDay = d.allDay;
        }
        break;
      }
      case 'DTEND': {
        const d = parseIcsDate(p.value, p.params);
        if (d) cur.end = d.date;
        break;
      }
      case 'DURATION': {
        const m = parseIcsDuration(p.value);
        if (m !== null) cur.durationMin = m;
        break;
      }
      case 'RRULE':
        cur.rrule = p.value.trim();
        break;
      case 'EXDATE':
        for (const v of p.value.split(',')) {
          const d = parseIcsDate(v, p.params);
          if (d) cur.exdates!.add(toISODate(d.date));
        }
        break;
      case 'RECURRENCE-ID': {
        const d = parseIcsDate(p.value, p.params);
        if (d) cur.recurrenceId = toISODate(d.date);
        break;
      }
      case 'STATUS':
        cur.cancelled = p.value.trim().toUpperCase() === 'CANCELLED';
        break;
    }
  }

  // Ändrade enskilda förekomster (RECURRENCE-ID) ersätter motsvarande förekomst i serien.
  const overrides = new Set(raw.filter((e) => e.recurrenceId).map((e) => `${e.uid}|${e.recurrenceId}`));
  const limit = opts.until ?? new Date();
  const out: IcsEvent[] = [];
  for (const ev of raw) {
    if (ev.cancelled) continue;
    const length = ev.end.getTime() - ev.start.getTime();
    const starts = ev.recurrenceId ? [ev.start] : expand(ev, limit);
    for (const s of starts) {
      const day = toISODate(s);
      if (!ev.recurrenceId && ev.rrule && (ev.exdates.has(day) || overrides.has(`${ev.uid}|${day}`))) continue;
      out.push({
        uid: ev.uid,
        summary: ev.summary,
        description: ev.description,
        location: ev.location,
        start: s,
        end: new Date(s.getTime() + length),
        allDay: ev.allDay,
        key: `${ev.uid || `${ev.summary}|${s.toISOString()}`}|${ev.recurrenceId ?? (ev.rrule ? day : '')}`,
      });
    }
  }
  return out.filter((e) => !opts.until || e.start <= opts.until).sort((a, b) => a.start.getTime() - b.start.getTime());
}

/* ---------- Från händelse till registrering ---------- */

export type FieldSource = 'summary' | 'location' | 'description' | 'none';

export interface ImportMapping {
  project: Exclude<FieldSource, 'none'>;
  description: FieldSource;
  /** Om timmar saknas i texten: använd förvald arbetstid eller händelsens klockslag. */
  timeFallback?: 'default' | 'duration';
}

export interface ImportCandidate {
  key: string;
  date: ISODate;
  projectName: string;
  description: string;
  minutes: number;
  /** Hur tiden bestämdes. */
  timeSource: 'text' | 'duration' | 'default';
  event: IcsEvent;
}

/** Hittar arbetstid i text: "8 h", "7,5 tim", "7.5 timmar", "8h", "7 h 30 min". */
export function hoursFromText(text: string): number | null {
  const t = text.toLowerCase();
  let m = t.match(/(\d{1,2})\s*(?:h|tim|timmar|timme)\s*(\d{1,2})\s*(?:min|m)\b/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:h|tim|timmar|timme|t)\b/);
  if (m) {
    const minutes = Math.round(Number(m[1].replace(',', '.')) * 60);
    if (minutes > 0 && minutes <= 24 * 60) return minutes;
  }
  return null;
}

const HOURS_ONLY_LINE = /^\s*(?:(?:tid|arbetstid|timmar|jobbat|arbetat)\s*[:.-]?\s*)?\d{1,2}(?:[.,]\d{1,2})?\s*(?:h|tim|timmar|timme|t)(?:\s*\d{1,2}\s*(?:min|m))?\.?\s*$/i;

/** Tar bort rader som bara anger arbetstiden (t.ex. "8 tim"), eftersom tiden sparas separat. */
export function stripHoursLines(text: string): string {
  return text
    .split('\n')
    .filter((l) => !HOURS_ONLY_LINE.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function field(ev: IcsEvent, src: FieldSource): string {
  if (src === 'summary') return ev.summary;
  if (src === 'location') return ev.location.split('\n')[0];
  if (src === 'description') return ev.description;
  return '';
}

export function toCandidates(
  events: IcsEvent[],
  mapping: ImportMapping,
  defaultMinutes: number,
  workdays: number[] = [1, 2, 3, 4, 5],
): ImportCandidate[] {
  // Heldagshändelser över flera dagar delas upp i en registrering per arbetsdag.
  const days: IcsEvent[] = [];
  const wd = new Set(workdays);
  for (const ev of events) {
    const spanDays = Math.round((ev.end.getTime() - ev.start.getTime()) / 86_400_000);
    if (ev.allDay && spanDays > 1) {
      for (let i = 0; i < Math.min(spanDays, 366); i++) {
        const s = new Date(ev.start.getFullYear(), ev.start.getMonth(), ev.start.getDate() + i);
        if (!wd.has(isoWeekday(toISODate(s)))) continue;
        days.push({ ...ev, start: s, end: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1), key: `${ev.key}|${toISODate(s)}` });
      }
    } else days.push(ev);
  }
  return days.map((ev) => {
    const fromText = hoursFromText(`${ev.summary}\n${ev.description}`);
    const duration = Math.round((ev.end.getTime() - ev.start.getTime()) / 60000);
    let minutes: number;
    let timeSource: ImportCandidate['timeSource'];
    if (fromText !== null) {
      minutes = fromText;
      timeSource = 'text';
    } else if ((mapping.timeFallback ?? 'default') === 'duration' && !ev.allDay && duration > 0 && duration <= 24 * 60) {
      minutes = duration;
      timeSource = 'duration';
    } else {
      minutes = defaultMinutes;
      timeSource = 'default';
    }
    let projectName = field(ev, mapping.project).trim() || ev.summary.trim() || 'Okänd arbetsplats';
    // "Villa Andersson 8 h" → "Villa Andersson"
    projectName =
      projectName
        .split('\n')[0]
        .replace(/[\s,–-]*\d{1,2}(?:[.,]\d{1,2})?\s*(?:h|tim|timmar|timme|t)\b\.?\s*$/i, '')
        .trim()
        .slice(0, 120) || projectName.split('\n')[0].trim();
    const description = mapping.description === mapping.project ? '' : stripHoursLines(field(ev, mapping.description));
    return { key: ev.key, date: toISODate(ev.start), projectName, description, minutes, timeSource, event: ev };
  });
}
