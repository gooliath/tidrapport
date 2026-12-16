import { jsPDF } from 'jspdf';
import { formatKr } from './money';
import type { ReportModel, ReportOptions } from './report';
import { formatDateCompact, formatDayShort, formatHoursNumber, formatHours, todayISO } from './time';

const GREEN: [number, number, number] = [63, 125, 90];
const INK: [number, number, number] = [31, 35, 38];
const MUTED: [number, number, number] = [110, 112, 110];
const LINE: [number, number, number] = [222, 216, 206];

/** Genererar en PDF helt lokalt i webbläsaren. */
export function buildPdf(model: ReportModel, options: ReportOptions): Blob {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: model.title, creator: 'Tidrapport', subject: 'Tidrapport' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 18;
  const colDate = M;
  const colText = M + 34;
  const colHours = pageW - M;
  const textWidth = colHours - 22 - colText;
  let y = M;

  const setColor = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);

  const header = () => {
    doc.setFillColor(GREEN[0], GREEN[1], GREEN[2]);
    doc.rect(0, 0, pageW, 4, 'F');
    y = M;
  };

  const tableHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    setColor(MUTED);
    doc.text('DATUM', colDate, y);
    doc.text('PROJEKT OCH UTFÖRT ARBETE', colText, y);
    doc.text('TIMMAR', colHours, y, { align: 'right' });
    y += 2.5;
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
    doc.setLineWidth(0.3);
    doc.line(M, y, pageW - M, y);
    y += 6;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 20) {
      doc.addPage();
      header();
      tableHeader();
    }
  };

  header();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  setColor(INK);
  doc.text('Tidrapport', M, y + 4);
  y += 12;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  setColor(INK);
  doc.text(model.heading.charAt(0) + model.heading.slice(1).toLowerCase(), M, y);
  y += 6;
  doc.setFontSize(10);
  setColor(MUTED);
  if (model.nameLine) {
    doc.text(model.nameLine, M, y);
    y += 5;
  }
  if (model.projectLine) {
    doc.text(model.projectLine, M, y);
    y += 5;
  }
  doc.text(`Period: ${formatDateCompact(model.range.from)} – ${formatDateCompact(model.range.to)}`, M, y);
  y += 11;

  tableHeader();

  if (model.days.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    setColor(MUTED);
    doc.text('Inga registreringar under perioden.', colText, y);
    y += 8;
  }

  for (const day of model.days) {
    day.items.forEach((item, i) => {
      const desc = item.entry.description.trim();
      const note = options.includeNotes ? item.entry.note.trim() : '';
      const customer = options.includeCustomer ? item.project?.customer ?? '' : '';
      doc.setFontSize(10);
      const descLines: string[] = desc ? doc.splitTextToSize(desc, textWidth) : [];
      const noteLines: string[] = note ? doc.splitTextToSize(`Anteckning: ${note}`, textWidth) : [];
      const parking = item.entry.parkingOre > 0 ? `Parkering: ${formatKr(item.entry.parkingOre)}` : '';
      const rowH = 5 + (customer ? 4.5 : 0) + descLines.length * 4.6 + noteLines.length * 4.4 + (parking ? 4.4 : 0) + 4;
      ensureSpace(rowH);

      if (i === 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        setColor(INK);
        doc.text(formatDayShort(day.date), colDate, y);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      setColor(INK);
      doc.text(item.projectName, colText, y, { maxWidth: textWidth });
      doc.setFont('helvetica', 'normal');
      doc.text(formatHoursNumber(item.entry.minutes), colHours, y, { align: 'right' });
      let ly = y + 5;
      if (customer) {
        setColor(MUTED);
        doc.setFontSize(9);
        doc.text(`Kund: ${customer}`, colText, ly);
        ly += 4.5;
      }
      doc.setFontSize(10);
      setColor(INK);
      for (const l of descLines) {
        doc.text(l, colText, ly);
        ly += 4.6;
      }
      if (noteLines.length) {
        doc.setFontSize(9);
        setColor(MUTED);
        for (const l of noteLines) {
          doc.text(l, colText, ly);
          ly += 4.4;
        }
      }
      if (parking) {
        doc.setFontSize(9);
        setColor(MUTED);
        doc.text(parking, colText, ly);
        ly += 4.4;
      }
      y = ly + 2;
      const last = i === day.items.length - 1;
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
      doc.setLineWidth(last ? 0.3 : 0.1);
      doc.line(last ? M : colText, y - 1, pageW - M, y - 1);
      y += 4;
    });
  }

  ensureSpace(14 + (model.projectTotals.length > 1 ? model.projectTotals.length * 5 + 6 : 0));
  if (model.projectTotals.length > 1) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    setColor(MUTED);
    doc.text('PER PROJEKT', colText, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    setColor(INK);
    for (const t of model.projectTotals) {
      doc.text(t.name, colText, y, { maxWidth: textWidth });
      doc.text(formatHoursNumber(t.minutes), colHours, y, { align: 'right' });
      y += 5;
    }
    y += 2;
  }
  doc.setFillColor(244, 241, 236);
  doc.roundedRect(M, y - 5, pageW - 2 * M, 11, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  setColor(INK);
  doc.text('Totalt', colText, y + 2);
  doc.text(formatHours(model.totalMinutes), colHours - 3, y + 2, { align: 'right' });
  if (model.totalParkingOre > 0) {
    y += 13;
    ensureSpace(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text('Parkering totalt', colText, y);
    doc.text(formatKr(model.totalParkingOre), colHours - 3, y, { align: 'right' });
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setColor(MUTED);
    doc.text(`Skapad ${formatDateCompact(todayISO())} med Tidrapport`, M, pageH - 10);
    doc.text(`Sida ${p} av ${pages}`, pageW - M, pageH - 10, { align: 'right' });
  }

  return doc.output('blob');
}
