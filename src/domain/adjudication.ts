// Pure claim adjudication: given a claim, the member's plan and year-to-date accumulators,
// work out what the plan pays and what the member owes. No I/O, so it is fully unit-testable.
//
// Money is integer cents; rates are basis points (10000 = 100%).

export const DenialReason = {
  COVERAGE_INACTIVE: 'COVERAGE_INACTIVE',
  NOT_COVERED: 'NOT_COVERED',
  INVALID_UNITS: 'INVALID_UNITS',
} as const;
export type DenialReason = (typeof DenialReason)[keyof typeof DenialReason];

export interface PlanTerms {
  deductibleCents: number;
  outOfPocketMaxCents: number;
  inNetworkCoinsuranceBps: number;
  outNetworkCoinsuranceBps: number;
}

export interface Accumulators {
  deductibleMetCents: number;
  outOfPocketMetCents: number;
}

export interface LineInput {
  lineNumber: number;
  procedureCode: string;
  units: number;
  billedCents: number;
}

export interface AdjudicationInput {
  /** Null when the member had no active enrollment on the service date. */
  plan: PlanTerms | null;
  inNetwork: boolean;
  accumulators: Accumulators;
  /** Allowed amount per unit, keyed by procedure code. Missing code = not covered. */
  feeSchedule: ReadonlyMap<string, number>;
  lines: readonly LineInput[];
}

export interface LineResult {
  lineNumber: number;
  allowedCents: number;
  deductibleCents: number;
  coinsuranceCents: number;
  memberOwesCents: number;
  planPaysCents: number;
  denialReason: DenialReason | null;
}

export interface AdjudicationResult {
  /** True when every line is denied (or the whole claim is). */
  denied: boolean;
  denialReason: DenialReason | null;
  lines: LineResult[];
  totals: {
    billedCents: number;
    allowedCents: number;
    planPaysCents: number;
    memberOwesCents: number;
  };
  accumulators: Accumulators;
}

function deniedLine(lineNumber: number, reason: DenialReason): LineResult {
  return {
    lineNumber,
    allowedCents: 0,
    deductibleCents: 0,
    coinsuranceCents: 0,
    memberOwesCents: 0,
    planPaysCents: 0,
    denialReason: reason,
  };
}

/** Basis-point share of an amount, rounded half up to the nearest cent. */
export function applyRate(amountCents: number, bps: number): number {
  return Math.round((amountCents * bps) / 10_000);
}

export function adjudicate(input: AdjudicationInput): AdjudicationResult {
  const billedCents = input.lines.reduce((sum, l) => sum + l.billedCents, 0);
  const { plan } = input;

  if (plan === null) {
    const lines = input.lines.map((l) => deniedLine(l.lineNumber, DenialReason.COVERAGE_INACTIVE));
    return {
      denied: true,
      denialReason: DenialReason.COVERAGE_INACTIVE,
      lines,
      totals: { billedCents, allowedCents: 0, planPaysCents: 0, memberOwesCents: 0 },
      accumulators: { ...input.accumulators },
    };
  }

  const coinsuranceBps = input.inNetwork
    ? plan.inNetworkCoinsuranceBps
    : plan.outNetworkCoinsuranceBps;
  let { deductibleMetCents, outOfPocketMetCents } = input.accumulators;

  // Lines are processed in line-number order so deductible consumption is deterministic.
  const ordered = [...input.lines].sort((a, b) => a.lineNumber - b.lineNumber);
  const lines = ordered.map((line): LineResult => {
    if (!Number.isInteger(line.units) || line.units < 1) {
      return deniedLine(line.lineNumber, DenialReason.INVALID_UNITS);
    }
    const perUnit = input.feeSchedule.get(line.procedureCode);
    if (perUnit === undefined) {
      return deniedLine(line.lineNumber, DenialReason.NOT_COVERED);
    }

    // The payer never recognizes more than was billed.
    const allowedCents = Math.min(line.billedCents, perUnit * line.units);

    const deductibleRemaining = Math.max(0, plan.deductibleCents - deductibleMetCents);
    let deductibleCents = Math.min(allowedCents, deductibleRemaining);
    let coinsuranceCents = applyRate(allowedCents - deductibleCents, coinsuranceBps);

    // Out-of-pocket max caps the member's total share for the year.
    const oopRemaining = Math.max(0, plan.outOfPocketMaxCents - outOfPocketMetCents);
    if (deductibleCents + coinsuranceCents > oopRemaining) {
      deductibleCents = Math.min(deductibleCents, oopRemaining);
      coinsuranceCents = oopRemaining - deductibleCents;
    }
    const memberOwesCents = deductibleCents + coinsuranceCents;

    deductibleMetCents += deductibleCents;
    outOfPocketMetCents += memberOwesCents;

    return {
      lineNumber: line.lineNumber,
      allowedCents,
      deductibleCents,
      coinsuranceCents,
      memberOwesCents,
      planPaysCents: allowedCents - memberOwesCents,
      denialReason: null,
    };
  });

  const paid = lines.filter((l) => l.denialReason === null);
  const denied = paid.length === 0;
  return {
    denied,
    // When everything is denied, report the first line's reason at claim level.
    denialReason: denied ? (lines[0]?.denialReason ?? null) : null,
    lines,
    totals: {
      billedCents,
      allowedCents: paid.reduce((s, l) => s + l.allowedCents, 0),
      planPaysCents: paid.reduce((s, l) => s + l.planPaysCents, 0),
      memberOwesCents: paid.reduce((s, l) => s + l.memberOwesCents, 0),
    },
    accumulators: { deductibleMetCents, outOfPocketMetCents },
  };
}
