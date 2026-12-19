import { describe, expect, it } from 'vitest';
import { canTransition, isTerminal } from '../../src/domain/claimStatus.ts';

describe('claim status transitions', () => {
  it.each([
    ['SUBMITTED', 'IN_REVIEW'],
    ['SUBMITTED', 'DENIED'],
    ['IN_REVIEW', 'APPROVED'],
    ['IN_REVIEW', 'DENIED'],
    ['APPROVED', 'PAID'],
  ] as const)('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    ['SUBMITTED', 'APPROVED'], // must be reviewed first
    ['SUBMITTED', 'PAID'],
    ['IN_REVIEW', 'PAID'], // must be approved first
    ['APPROVED', 'DENIED'],
    ['DENIED', 'IN_REVIEW'],
    ['PAID', 'APPROVED'],
  ] as const)('rejects %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  it('treats DENIED and PAID as terminal', () => {
    expect(isTerminal('DENIED')).toBe(true);
    expect(isTerminal('PAID')).toBe(true);
    expect(isTerminal('IN_REVIEW')).toBe(false);
  });
});
