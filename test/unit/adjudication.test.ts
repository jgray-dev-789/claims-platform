import { describe, expect, it } from 'vitest';
import {
  adjudicate,
  applyRate,
  type AdjudicationInput,
  type PlanTerms,
} from '../../src/domain/adjudication.ts';

// $1,000 deductible, $3,000 out-of-pocket max, 20% in network / 40% out of network.
const plan: PlanTerms = {
  deductibleCents: 100_000,
  outOfPocketMaxCents: 300_000,
  inNetworkCoinsuranceBps: 2_000,
  outNetworkCoinsuranceBps: 4_000,
};

const feeSchedule = new Map([
  ['99213', 11_000], // $110 office visit
  ['73721', 42_000], // $420 MRI
  ['29881', 210_000], // $2,100 surgery
]);

function input(overrides: Partial<AdjudicationInput> = {}): AdjudicationInput {
  return {
    plan,
    inNetwork: true,
    accumulators: { deductibleMetCents: 0, outOfPocketMetCents: 0 },
    feeSchedule,
    lines: [{ lineNumber: 1, procedureCode: '99213', units: 1, billedCents: 20_000 }],
    ...overrides,
  };
}

describe('applyRate', () => {
  it('takes a basis-point share and rounds half up to the cent', () => {
    expect(applyRate(10_000, 2_000)).toBe(2_000);
    expect(applyRate(1, 5_000)).toBe(1); // 0.5 cents rounds up
    expect(applyRate(0, 2_000)).toBe(0);
  });
});

describe('adjudicate', () => {
  it('caps the allowed amount at the fee schedule and applies it all to the deductible', () => {
    const r = adjudicate(input());
    expect(r.denied).toBe(false);
    expect(r.lines[0]).toMatchObject({
      allowedCents: 11_000, // billed $200, schedule $110
      deductibleCents: 11_000,
      coinsuranceCents: 0,
      memberOwesCents: 11_000,
      planPaysCents: 0,
      denialReason: null,
    });
    expect(r.accumulators).toEqual({ deductibleMetCents: 11_000, outOfPocketMetCents: 11_000 });
  });

  it('never allows more than was billed', () => {
    const r = adjudicate(
      input({ lines: [{ lineNumber: 1, procedureCode: '99213', units: 1, billedCents: 9_000 }] }),
    );
    expect(r.lines[0]?.allowedCents).toBe(9_000);
  });

  it('applies coinsurance once the deductible is met', () => {
    const r = adjudicate(
      input({ accumulators: { deductibleMetCents: 100_000, outOfPocketMetCents: 100_000 } }),
    );
    expect(r.lines[0]).toMatchObject({
      deductibleCents: 0,
      coinsuranceCents: 2_200, // 20% of $110
      memberOwesCents: 2_200,
      planPaysCents: 8_800,
    });
  });

  it('splits a line across the remaining deductible and coinsurance', () => {
    const r = adjudicate(
      input({
        accumulators: { deductibleMetCents: 90_000, outOfPocketMetCents: 90_000 },
        lines: [{ lineNumber: 1, procedureCode: '73721', units: 1, billedCents: 42_000 }],
      }),
    );
    // $100 left on the deductible, then 20% of the remaining $320 = $64.
    expect(r.lines[0]).toMatchObject({
      deductibleCents: 10_000,
      coinsuranceCents: 6_400,
      memberOwesCents: 16_400,
      planPaysCents: 25_600,
    });
    expect(r.accumulators.deductibleMetCents).toBe(100_000);
  });

  it('uses the out-of-network coinsurance rate', () => {
    const r = adjudicate(
      input({
        inNetwork: false,
        accumulators: { deductibleMetCents: 100_000, outOfPocketMetCents: 100_000 },
      }),
    );
    expect(r.lines[0]?.coinsuranceCents).toBe(4_400); // 40% of $110
  });

  it('stops member cost-sharing at the out-of-pocket max', () => {
    const r = adjudicate(
      input({
        accumulators: { deductibleMetCents: 100_000, outOfPocketMetCents: 290_000 },
        lines: [{ lineNumber: 1, procedureCode: '29881', units: 1, billedCents: 250_000 }],
      }),
    );
    // 20% of $2,100 would be $420, but only $100 remains before the max.
    expect(r.lines[0]).toMatchObject({ memberOwesCents: 10_000, planPaysCents: 200_000 });
    expect(r.accumulators.outOfPocketMetCents).toBe(300_000);
  });

  it('carries accumulator changes from one line to the next', () => {
    const r = adjudicate(
      input({
        lines: [
          { lineNumber: 2, procedureCode: '73721', units: 1, billedCents: 42_000 },
          { lineNumber: 1, procedureCode: '29881', units: 1, billedCents: 210_000 },
        ],
      }),
    );
    // Line 1 (surgery) is processed first and uses up the whole $1,000 deductible.
    expect(r.lines.map((l) => l.lineNumber)).toEqual([1, 2]);
    expect(r.lines[0]).toMatchObject({ deductibleCents: 100_000, coinsuranceCents: 22_000 });
    expect(r.lines[1]).toMatchObject({ deductibleCents: 0, coinsuranceCents: 8_400 });
    expect(r.totals).toEqual({
      billedCents: 252_000,
      allowedCents: 252_000,
      memberOwesCents: 130_400,
      planPaysCents: 121_600,
    });
  });

  it('multiplies the fee schedule by units', () => {
    const r = adjudicate(
      input({ lines: [{ lineNumber: 1, procedureCode: '99213', units: 3, billedCents: 50_000 }] }),
    );
    expect(r.lines[0]?.allowedCents).toBe(33_000);
  });

  it('denies lines whose procedure is not in the fee schedule, and pays the rest', () => {
    const r = adjudicate(
      input({
        accumulators: { deductibleMetCents: 100_000, outOfPocketMetCents: 100_000 },
        lines: [
          { lineNumber: 1, procedureCode: '99213', units: 1, billedCents: 11_000 },
          { lineNumber: 2, procedureCode: '00000', units: 1, billedCents: 5_000 },
        ],
      }),
    );
    expect(r.denied).toBe(false);
    expect(r.lines[1]).toMatchObject({ denialReason: 'NOT_COVERED', planPaysCents: 0 });
    expect(r.totals.billedCents).toBe(16_000);
    expect(r.totals.allowedCents).toBe(11_000);
  });

  it('denies the whole claim when every line is denied', () => {
    const r = adjudicate(
      input({ lines: [{ lineNumber: 1, procedureCode: '00000', units: 1, billedCents: 5_000 }] }),
    );
    expect(r.denied).toBe(true);
    expect(r.denialReason).toBe('NOT_COVERED');
  });

  it('denies the whole claim when there is no active coverage, leaving accumulators alone', () => {
    const accumulators = { deductibleMetCents: 5_000, outOfPocketMetCents: 5_000 };
    const r = adjudicate(input({ plan: null, accumulators }));
    expect(r.denied).toBe(true);
    expect(r.denialReason).toBe('COVERAGE_INACTIVE');
    expect(r.accumulators).toEqual(accumulators);
    expect(r.totals.planPaysCents).toBe(0);
  });

  it('keeps plan pays + member owes equal to allowed on every line', () => {
    const r = adjudicate(
      input({
        accumulators: { deductibleMetCents: 33_333, outOfPocketMetCents: 77_777 },
        lines: [
          { lineNumber: 1, procedureCode: '99213', units: 1, billedCents: 10_999 },
          { lineNumber: 2, procedureCode: '73721', units: 1, billedCents: 41_234 },
          { lineNumber: 3, procedureCode: '29881', units: 1, billedCents: 199_999 },
        ],
      }),
    );
    for (const line of r.lines) {
      expect(line.planPaysCents + line.memberOwesCents).toBe(line.allowedCents);
      expect(line.planPaysCents).toBeGreaterThanOrEqual(0);
    }
  });
});
