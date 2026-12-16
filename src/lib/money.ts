/** Belopp lagras som heltal i ören för att undvika avrundningsfel. */

export const MAX_ORE = 100_000_00; // 100 000 kr

/** 4500 → "45 kr", 4550 → "45,50 kr", 123400 → "1 234 kr". */
export function formatKr(ore: number): string {
  const kr = ore / 100;
  const whole = Number.isInteger(kr);
  const s = kr.toLocaleString('sv-SE', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).replace(/ /g, ' ');
  return `${s} kr`;
}

/** Siffror utan "kr" för fält och CSV: 4550 → "45,50", 4500 → "45". */
export function formatKrNumber(ore: number): string {
  if (ore % 100 === 0) return String(ore / 100);
  return (ore / 100).toFixed(2).replace('.', ',');
}

/** Tolkar "45", "45,50", "45.5", "45 kr", "45:-". Tomt = 0. Ogiltigt = null. */
export function parseKr(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, '').replace(/kr$|:-$/, '');
  if (!s) return 0;
  if (!/^\d{1,6}(?:[.,]\d{0,2})?$/.test(s)) return null;
  const ore = Math.round(Number(s.replace(',', '.')) * 100);
  return ore > MAX_ORE ? null : ore;
}
