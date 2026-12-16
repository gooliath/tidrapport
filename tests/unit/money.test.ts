import { describe, expect, it } from 'vitest';
import { formatKr, formatKrNumber, parseKr } from '../../src/lib/money';

describe('belopp i ören', () => {
  it.each([
    ['45', 4500],
    ['45,50', 4550],
    ['45.5', 4550],
    ['45 kr', 4500],
    ['45:-', 4500],
    ['1 200', 120000],
    ['', 0],
    ['0', 0],
  ])('tolkar "%s" som %i öre', (input, ore) => {
    expect(parseKr(input)).toBe(ore);
  });

  it.each(['abc', '-5', '4,555', '1000001'])('avvisar "%s"', (input) => {
    expect(parseKr(input)).toBeNull();
  });

  it('formaterar på svenska', () => {
    expect(formatKr(4500)).toBe('45 kr');
    expect(formatKr(4550)).toBe('45,50 kr');
    expect(formatKr(123400)).toBe('1 234 kr');
    expect(formatKrNumber(4550)).toBe('45,50');
    expect(formatKrNumber(4500)).toBe('45');
  });
});
