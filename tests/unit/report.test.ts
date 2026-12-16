import { describe, expect, it } from 'vitest';
import { buildCsv } from '../../src/lib/csv';
import { presetRange, rangeTitle } from '../../src/lib/ranges';
import { buildReportModel, filterEntries, renderReportText, type ReportOptions } from '../../src/lib/report';
import { entry, project } from './fixtures';

const villa = project('Villa Andersson', { customer: 'Anna Andersson' });
const eriksson = project('Eriksson');
const entries = [
  entry('2026-12-14', villa, 'Monterat innerväggar och isolerat.', 480, { note: 'Hämtade gips' }),
  entry('2026-12-15', villa, 'Gipsat väggar och tak.', 480),
  entry('2026-12-16', eriksson, 'Monterat kök och passbitar.', 450),
  entry('2026-12-08', eriksson, 'Rivning.', 300),
];
const opts: ReportOptions = { includeNotes: false, includeCustomer: false, nameLine: '' };
const week51 = { from: '2026-12-14', to: '2026-12-20' };

describe('textrapport', () => {
  it('följer exempelformatet exakt', () => {
    const model = buildReportModel(entries, [villa, eriksson], { range: week51, projectIds: [], onlyUnreported: false }, opts);
    const text = renderReportText(model, opts);
    expect(text).toContain(`TIDRAPPORT – VECKA 51, 2026

Måndag 14/12
Villa Andersson
Monterat innerväggar och isolerat.
8 timmar

Tisdag 15/12
Villa Andersson
Gipsat väggar och tak.
8 timmar

Onsdag 16/12
Eriksson
Monterat kök och passbitar.
7,5 timmar
`);
    expect(text.endsWith('Totalt: 23,5 timmar')).toBe(true);
    expect(model.totalMinutes).toBe(1410);
    expect(text).not.toContain('Hämtade gips');
  });

  it('kan ta med anteckningar, kund och namn', () => {
    const o = { includeNotes: true, includeCustomer: true, nameLine: 'Patrik Gustavsson · Bygg AB' };
    const model = buildReportModel(entries, [villa, eriksson], { range: week51, projectIds: [], onlyUnreported: false }, o);
    const text = renderReportText(model, o);
    expect(text).toContain('Anteckning: Hämtade gips');
    expect(text).toContain('Kund: Anna Andersson');
    expect(text.split('\n')[1]).toBe('Patrik Gustavsson · Bygg AB');
  });

  it('summerar flera projekt samma dag', () => {
    const same = [entry('2026-12-16', villa, 'Förmiddag', 240), entry('2026-12-16', eriksson, 'Eftermiddag', 225)];
    const range = { from: '2026-12-16', to: '2026-12-16' };
    const model = buildReportModel(same, [villa, eriksson], { range, projectIds: [], onlyUnreported: false }, opts);
    const text = renderReportText(model, opts);
    expect(model.days).toHaveLength(1);
    expect(text).toContain('Summa onsdag 16/12: 7,75 timmar');
    expect(text).toContain('Per projekt:');
    expect(text.split('\n')[0]).toBe('TIDRAPPORT – ONSDAG 16 DECEMBER 2026');
  });

  it('filtrerar på projekt och datumintervall', () => {
    const model = buildReportModel(entries, [villa, eriksson], { range: { from: '2026-12-01', to: '2026-12-31' }, projectIds: [eriksson.id], onlyUnreported: false }, opts);
    expect(model.entryCount).toBe(2);
    expect(model.totalMinutes).toBe(750);
    expect(model.projectLine).toBe('Projekt: Eriksson');
    expect(model.title).toBe('TIDRAPPORT – DECEMBER 2026');
  });

  it('kan exportera enbart ej rapporterade, inklusive ändrade efter rapport', () => {
    const list = [
      entry('2026-12-14', villa, 'a', 60, { reportId: 'r1', reportedAt: 'x' }),
      entry('2026-12-15', villa, 'b', 60, { reportId: 'r1', reportedAt: 'x', changedAfterReport: true }),
      entry('2026-12-16', villa, 'c', 60),
    ];
    const res = filterEntries(list, { range: week51, projectIds: [], onlyUnreported: true });
    expect(res.map((e) => e.description)).toEqual(['b', 'c']);
  });

  it('visar tom rapport tydligt', () => {
    const model = buildReportModel([], [], { range: week51, projectIds: [], onlyUnreported: false }, opts);
    expect(renderReportText(model, opts)).toContain('Inga registreringar under perioden.');
  });
});

describe('perioder', () => {
  const today = '2026-12-16';
  it.each([
    ['today', '2026-12-16', '2026-12-16'],
    ['yesterday', '2026-12-15', '2026-12-15'],
    ['thisWeek', '2026-12-14', '2026-12-20'],
    ['lastWeek', '2026-12-07', '2026-12-13'],
    ['thisMonth', '2026-12-01', '2026-12-31'],
    ['lastMonth', '2026-11-01', '2026-11-30'],
  ] as const)('%s', (preset, from, to) => {
    expect(presetRange(preset, today)).toEqual({ from, to });
  });

  it('hanterar årsskiften', () => {
    expect(presetRange('lastWeek', '2027-01-05')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(presetRange('lastMonth', '2027-01-05')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(rangeTitle({ from: '2026-12-28', to: '2027-01-03' })).toBe('VECKA 53, 2026');
    expect(rangeTitle({ from: '2026-12-20', to: '2027-01-10' })).toBe('20/12 2026–10/1 2027');
    expect(rangeTitle({ from: '2026-12-01', to: '2026-12-16' })).toBe('1/12–16/12 2026');
  });
});

describe('CSV för svensk Excel', () => {
  it('använder BOM, semikolon, decimalkomma och CRLF', () => {
    const model = buildReportModel(entries, [villa, eriksson], { range: week51, projectIds: [], onlyUnreported: false }, opts);
    const csv = buildCsv(model, opts);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('Datum;Veckodag;Vecka;Projekt;Beskrivning;Timmar;Minuter;Parkering (kr);Rapporterad');
    expect(lines[3]).toBe('2026-12-16;Onsdag;51;Eriksson;Monterat kök och passbitar.;7,5;450;;Nej');
    expect(lines[4]).toBe('Totalt;;;;;23,5;1410;;');
  });

  it('citerar fält med semikolon, citattecken och radbrytningar samt skyddar mot formler', () => {
    const tricky = [entry('2026-12-14', villa, 'Väggar; tak "fönster"\nrad 2', 60), entry('2026-12-15', villa, '=SUMMA(A1)', 60)];
    const model = buildReportModel(tricky, [villa], { range: week51, projectIds: [], onlyUnreported: false }, opts);
    const csv = buildCsv(model, opts);
    expect(csv).toContain('"Väggar; tak ""fönster""\nrad 2"');
    expect(csv).toContain(";'=SUMMA(A1);");
  });

  it('kan ta med kund och anteckningar', () => {
    const o = { ...opts, includeNotes: true, includeCustomer: true };
    const model = buildReportModel(entries, [villa, eriksson], { range: week51, projectIds: [], onlyUnreported: false }, o);
    const header = buildCsv(model, o).slice(1).split('\r\n')[0];
    expect(header).toBe('Datum;Veckodag;Vecka;Projekt;Kund;Beskrivning;Timmar;Minuter;Parkering (kr);Anteckning;Rapporterad');
  });
});

describe('parkering', () => {
  it('visas per registrering och summeras i text och CSV', () => {
    const list = [
      entry('2026-12-14', villa, 'Väggar', 480, { parkingOre: 4500 }),
      entry('2026-12-15', villa, 'Tak', 480),
      entry('2026-12-16', eriksson, 'Kök', 450, { parkingOre: 2550 }),
    ];
    const model = buildReportModel(list, [villa, eriksson], { range: week51, projectIds: [], onlyUnreported: false }, opts);
    expect(model.totalParkingOre).toBe(7050);
    const text = renderReportText(model, opts);
    expect(text).toContain('Väggar\n8 timmar\nParkering: 45 kr');
    expect(text).toContain('Parkering: 25,50 kr');
    expect(text.endsWith('Totalt: 23,5 timmar\nParkering totalt: 70,50 kr')).toBe(true);
    const csv = buildCsv(model, opts).slice(1).split('\r\n');
    expect(csv[1]).toBe('2026-12-14;Måndag;51;Villa Andersson;Väggar;8;480;45;Nej');
    expect(csv[3]).toBe('2026-12-16;Onsdag;51;Eriksson;Kök;7,5;450;25,50;Nej');
    expect(csv[4]).toBe('Totalt;;;;;23,5;1410;70,50;');
  });

  it('nämns inte när ingen parkering finns', () => {
    const model = buildReportModel(entries, [villa, eriksson], { range: week51, projectIds: [], onlyUnreported: false }, opts);
    expect(renderReportText(model, opts)).not.toContain('Parkering');
  });
});
