import { describe, expect, it } from 'vitest';
import { date, label, money, parseCodes, parseDollars, percent } from '../../web/src/format.ts';

describe('web console formatting', () => {
  it('formats cents as dollars', () => {
    expect(money(123456)).toBe('$1,234.56');
    expect(money(0)).toBe('$0.00');
    expect(money(null)).toBe('—');
  });

  it('parses typed dollar amounts into exact cents', () => {
    expect(parseDollars('250')).toBe(25000);
    expect(parseDollars('$1,234.5')).toBe(123450);
    expect(parseDollars('0.07')).toBe(7);
    expect(parseDollars('19.99')).toBe(1999); // no float error (19.99 * 100 = 1998.999…)
    expect(parseDollars('')).toBeNull();
    expect(parseDollars('-5')).toBeNull();
    expect(parseDollars('1.234')).toBeNull();
    expect(parseDollars('abc')).toBeNull();
  });

  it('formats basis points as a percentage', () => {
    expect(percent(2000)).toBe('20%');
    expect(percent(1250)).toBe('12.5%');
  });

  it('shows calendar dates without a time-zone shift', () => {
    expect(date('2026-06-01T00:00:00.000Z')).toBe('Jun 1, 2026');
    expect(date(null)).toBe('—');
  });

  it('turns codes into labels', () => {
    expect(label('IN_REVIEW')).toBe('In review');
    expect(label('COVERAGE_INACTIVE')).toBe('Coverage inactive');
  });

  it('splits diagnosis codes', () => {
    expect(parseCodes(' j06.9, R05.9  z00.00 ')).toEqual(['J06.9', 'R05.9', 'Z00.00']);
    expect(parseCodes(' , ')).toEqual([]);
  });
});
