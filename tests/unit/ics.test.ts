import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hoursFromText, parseIcs, parseIcsDuration, toCandidates } from '../../src/lib/ics';

const text = readFileSync(resolve(__dirname, '../fixtures/kalender.ics'), 'utf8');
const until = new Date(2026, 11, 17, 23, 59);

describe('kalenderfil (.ics)', () => {
  const events = parseIcs(text, { until });

  it('läser händelser som på iPhone: titel, anteckningar och tid', () => {
    const r = events.find((e) => e.summary === 'Rödaberg')!;
    expect(r.description).toBe('Flyttat sopor till sorterasäckar\nSkyfflat ut jord för att jämna ut gräsmatta\n\nKollat på jobb hemma hos Jessica&Tomas\n\nParkeringsböter :-(\n\n\n8tim');
    expect(r.start.getHours()).toBe(10);
    expect((r.end.getTime() - r.start.getTime()) / 60000).toBe(60);
  });

  it('ignorerar påminnelser, inställda och framtida händelser', () => {
    expect(events.some((e) => e.summary === 'Påminnelse' || e.summary === 'Inställt')).toBe(false);
    expect(events.some((e) => e.summary === 'Framtida jobb')).toBe(false);
  });

  it('expanderar upprepningar med undantag och ändrade förekomster', () => {
    const school = events.filter((e) => e.summary === 'Skolan').map((e) => `${e.start.getDate()}:${e.start.getHours()}`);
    // 1, 3 (undantagen), 8 (flyttad till 08), 10 dec
    expect(school).toEqual(['1:7', '8:8', '10:7']);
  });

  it('avvisar filer som inte är kalendrar', () => {
    expect(() => parseIcs('hej')).toThrow(/kalenderfil/);
  });

  it('tolkar varaktighet och timmar i text', () => {
    expect(parseIcsDuration('PT7H30M')).toBe(450);
    expect(parseIcsDuration('P1D')).toBe(1440);
    expect(hoursFromText('Villa 8 h')).toBe(480);
    expect(hoursFromText('jobbade 7,5 tim')).toBe(450);
    expect(hoursFromText('7 h 30 min')).toBe(450);
    expect(hoursFromText('Storgatan 1')).toBeNull();
    expect(hoursFromText('bytte 2 fönster')).toBeNull();
  });

  it('gör förslag på registreringar', () => {
    const c = toCandidates(events, { project: 'summary', description: 'description' }, 480);
    const by = (name: string) => c.filter((x) => x.projectName === name);
    // Tiden i anteckningarna gäller – inte klockslaget 10–11.
    expect(by('Rödaberg')[0]).toMatchObject({
      date: '2026-11-12',
      minutes: 480,
      timeSource: 'text',
      description: 'Flyttat sopor till sorterasäckar\nSkyfflat ut jord för att jämna ut gräsmatta\n\nKollat på jobb hemma hos Jessica&Tomas\n\nParkeringsböter :-(',
    });
    expect(by('Villa Andersson')[0]).toMatchObject({ minutes: 480, timeSource: 'text', description: 'Monterat innerväggar, isolerat' });
    // Utan timmar i texten används förvald arbetstid …
    expect(by('Eriksson')[0]).toMatchObject({ date: '2026-11-16', minutes: 480, timeSource: 'default' });
    // … eller händelsens klockslag om man väljer det.
    const withDuration = toCandidates(events, { project: 'summary', description: 'description', timeFallback: 'duration' }, 480);
    expect(withDuration.find((x) => x.projectName === 'Eriksson')).toMatchObject({ minutes: 450, timeSource: 'duration' });
    expect(by('Lagret')[0]).toMatchObject({ minutes: 480, timeSource: 'default' });
    // Heldag måndag–söndag blir fem arbetsdagar.
    expect(by('Brf Solsidan').map((x) => x.date)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']);
    expect(new Set(c.map((x) => x.key)).size).toBe(c.length);
  });

  it('läser tiden ur anteckningarna och tar bort tidsraden från beskrivningen', () => {
    const ev = { ...events[0], description: 'Flyttat sopor\nSkyfflat jord\n\n8 tim', key: 'x' };
    const [c] = toCandidates([ev], { project: 'summary', description: 'description' }, 480);
    expect(c.minutes).toBe(480);
    expect(c.timeSource).toBe('text');
    expect(c.description).toBe('Flyttat sopor\nSkyfflat jord');
    for (const [line, min] of [['7,5 tim', 450], ['8tim', 480], ['Tid: 6 timmar', 360], ['7.5h', 450], ['4 tim 30 min', 270]] as const) {
      const [d] = toCandidates([{ ...ev, description: `Gipsat\n${line}` }], { project: 'summary', description: 'description' }, 480);
      expect([d.minutes, d.description]).toEqual([min, 'Gipsat']);
    }
    // Tid mitt i en mening behålls i texten.
    const [inline] = toCandidates([{ ...ev, description: 'Gipsat tak 8 tim' }], { project: 'summary', description: 'description' }, 480);
    expect([inline.minutes, inline.description]).toEqual([480, 'Gipsat tak 8 tim']);
  });

  it('kan hämta arbetsplats från platsfältet', () => {
    const c = toCandidates(events, { project: 'location', description: 'summary' }, 480);
    expect(c.find((x) => x.description === 'Eriksson')!.projectName).toBe('Storgatan 1');
  });
});
