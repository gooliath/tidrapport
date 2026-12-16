import type { ReportModel, ReportOptions } from './report';
import { formatKrNumber } from './money';
import { capitalize, formatHoursNumber, isoWeek, isoWeekday, WEEKDAYS } from './time';

/**
 * CSV anpassad för svensk Excel: semikolon som avgränsare, decimalkomma,
 * UTF-8 med BOM (så att å, ä och ö visas rätt) och CRLF-radbrytningar.
 */
export function csvCell(value: string | number): string {
  const s = String(value);
  // Skydda mot att Excel tolkar text som formler.
  const safe = /^[=+\-@\t\r]/.test(s) && typeof value === 'string' ? `'${s}` : s;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildCsv(model: ReportModel, options: ReportOptions): string {
  const header = ['Datum', 'Veckodag', 'Vecka', 'Projekt'];
  if (options.includeCustomer) header.push('Kund');
  header.push('Beskrivning', 'Timmar', 'Minuter', 'Parkering (kr)');
  if (options.includeNotes) header.push('Anteckning');
  header.push('Rapporterad');

  const rows: string[][] = [header];
  for (const day of model.days) {
    for (const item of day.items) {
      const e = item.entry;
      const row = [e.date, capitalize(WEEKDAYS[isoWeekday(e.date) - 1]), String(isoWeek(e.date).week), item.projectName];
      if (options.includeCustomer) row.push(item.project?.customer ?? '');
      row.push(e.description, formatHoursNumber(e.minutes), String(e.minutes), e.parkingOre > 0 ? formatKrNumber(e.parkingOre) : '');
      if (options.includeNotes) row.push(e.note);
      row.push(e.reportId ? (e.changedAfterReport ? 'Ändrad efter rapport' : 'Ja') : 'Nej');
      rows.push(row);
    }
  }
  const totalRow = ['Totalt', '', '', ''];
  if (options.includeCustomer) totalRow.push('');
  totalRow.push('', formatHoursNumber(model.totalMinutes), String(model.totalMinutes), model.totalParkingOre > 0 ? formatKrNumber(model.totalParkingOre) : '');
  if (options.includeNotes) totalRow.push('');
  totalRow.push('');
  rows.push(totalRow);

  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
