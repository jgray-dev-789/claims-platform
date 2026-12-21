import { randomBytes } from 'node:crypto';
import type { Db } from '../db.ts';
import type { ClaimStatus } from '../../generated/prisma/enums.ts';
import type { Prisma } from '../../generated/prisma/client.ts';
import { adjudicate } from '../domain/adjudication.ts';
import { canTransition } from '../domain/claimStatus.ts';
import { ConflictError, NotFoundError } from '../errors.ts';

type Tx = Prisma.TransactionClient;

export interface SubmitClaimInput {
  memberId: string;
  providerId: string;
  serviceDate: Date;
  lines: { procedureCode: string; diagnosisCodes: string[]; units: number; billedCents: number }[];
}

// Names for display, so clients don't need a second lookup per claim.
const parties = {
  member: { select: { id: true, memberNumber: true, firstName: true, lastName: true } },
  provider: { select: { id: true, npi: true, name: true, inNetwork: true } },
} as const;
const claimInclude = { ...parties, lines: { orderBy: { lineNumber: 'asc' } } } as const;

function newClaimNumber(serviceDate: Date): string {
  const ymd = serviceDate.toISOString().slice(0, 10).replaceAll('-', '');
  return `CLM-${ymd}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

/**
 * Move a claim from one status to another, failing if another request changed it first.
 * The `where: { status: from }` makes the check-and-set atomic.
 */
async function transition(
  tx: Tx,
  claimId: string,
  from: ClaimStatus,
  to: ClaimStatus,
  actor: string,
  note: string | undefined,
  data: Prisma.ClaimUpdateManyMutationInput = {},
): Promise<void> {
  if (!canTransition(from, to)) {
    throw new ConflictError(`Claim cannot move from ${from} to ${to}`);
  }
  const { count } = await tx.claim.updateMany({
    where: { id: claimId, status: from },
    data: { ...data, status: to },
  });
  if (count !== 1) {
    throw new ConflictError(`Claim ${claimId} is no longer ${from}`);
  }
  await tx.claimEvent.create({
    data: { claimId, fromStatus: from, toStatus: to, actor, note: note ?? null },
  });
}

async function getStatus(tx: Tx, claimId: string): Promise<ClaimStatus> {
  const claim = await tx.claim.findUnique({ where: { id: claimId }, select: { status: true } });
  if (!claim) throw new NotFoundError('Claim', claimId);
  return claim.status;
}

export class ClaimsService {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async submit(input: SubmitClaimInput, actor: string) {
    const [member, provider] = await Promise.all([
      this.db.member.findUnique({ where: { id: input.memberId }, select: { id: true } }),
      this.db.provider.findUnique({ where: { id: input.providerId }, select: { id: true } }),
    ]);
    if (!member) throw new NotFoundError('Member', input.memberId);
    if (!provider) throw new NotFoundError('Provider', input.providerId);

    return this.db.$transaction(async (tx) => {
      const claim = await tx.claim.create({
        data: {
          claimNumber: newClaimNumber(input.serviceDate),
          memberId: input.memberId,
          providerId: input.providerId,
          serviceDate: input.serviceDate,
          totalBilledCents: input.lines.reduce((s, l) => s + l.billedCents, 0),
          lines: {
            create: input.lines.map((l, i) => ({ ...l, lineNumber: i + 1 })),
          },
        },
        include: claimInclude,
      });
      await tx.claimEvent.create({
        data: { claimId: claim.id, fromStatus: null, toStatus: 'SUBMITTED', actor },
      });
      return claim;
    });
  }

  async get(claimId: string) {
    const claim = await this.db.claim.findUnique({ where: { id: claimId }, include: claimInclude });
    if (!claim) throw new NotFoundError('Claim', claimId);
    return claim;
  }

  list(filter: { status?: ClaimStatus; memberId?: string; limit: number }) {
    return this.db.claim.findMany({
      where: { status: filter.status, memberId: filter.memberId },
      orderBy: { submittedAt: 'desc' },
      take: filter.limit,
      include: parties,
    });
  }

  async events(claimId: string) {
    await this.get(claimId);
    return this.db.claimEvent.findMany({ where: { claimId }, orderBy: { createdAt: 'asc' } });
  }

  async startReview(claimId: string, actor: string, note?: string) {
    await this.db.$transaction(async (tx) => {
      const status = await getStatus(tx, claimId);
      await transition(tx, claimId, status, 'IN_REVIEW', actor, note);
    });
    return this.get(claimId);
  }

  async deny(claimId: string, actor: string, note?: string) {
    await this.db.$transaction(async (tx) => {
      const status = await getStatus(tx, claimId);
      await transition(tx, claimId, status, 'DENIED', actor, note, {
        denialReason: 'MANUAL_DENIAL',
      });
    });
    return this.get(claimId);
  }

  async markPaid(claimId: string, actor: string, note?: string) {
    await this.db.$transaction(async (tx) => {
      const status = await getStatus(tx, claimId);
      await transition(tx, claimId, status, 'PAID', actor, note);
    });
    return this.get(claimId);
  }

  /**
   * Run the adjudication engine on an IN_REVIEW claim and record the outcome.
   * The member's accumulator row is locked for the duration so two claims for the same
   * member can't both consume the same remaining deductible.
   */
  async adjudicate(claimId: string, actor: string, note?: string) {
    await this.db.$transaction(async (tx) => {
      const claim = await tx.claim.findUnique({
        where: { id: claimId },
        include: { lines: true, provider: true },
      });
      if (!claim) throw new NotFoundError('Claim', claimId);
      if (claim.status !== 'IN_REVIEW') {
        throw new ConflictError(`Claim must be IN_REVIEW to adjudicate (is ${claim.status})`);
      }

      const enrollment = await tx.enrollment.findFirst({
        where: {
          memberId: claim.memberId,
          startDate: { lte: claim.serviceDate },
          OR: [{ endDate: null }, { endDate: { gte: claim.serviceDate } }],
        },
        include: { plan: true },
        orderBy: { startDate: 'desc' },
      });

      const planYear = claim.serviceDate.getUTCFullYear();
      await tx.accumulator.upsert({
        where: { memberId_planYear: { memberId: claim.memberId, planYear } },
        create: { memberId: claim.memberId, planYear },
        update: {},
      });
      const [acc] = await tx.$queryRaw<
        { deductibleMetCents: number; outOfPocketMetCents: number }[]
      >`
        SELECT "deductibleMetCents", "outOfPocketMetCents" FROM "Accumulator"
        WHERE "memberId" = ${claim.memberId} AND "planYear" = ${planYear}
        FOR UPDATE`;
      if (!acc) throw new Error('accumulator row missing after upsert');

      const codes = [...new Set(claim.lines.map((l) => l.procedureCode))];
      const procedures = await tx.procedureCode.findMany({ where: { code: { in: codes } } });

      const result = adjudicate({
        plan: enrollment?.plan ?? null,
        inNetwork: claim.provider.inNetwork,
        accumulators: acc,
        feeSchedule: new Map(procedures.map((p) => [p.code, p.allowedCents])),
        lines: claim.lines,
      });

      for (const line of result.lines) {
        await tx.claimLine.update({
          where: { claimId_lineNumber: { claimId, lineNumber: line.lineNumber } },
          data: {
            allowedCents: line.allowedCents,
            deductibleCents: line.deductibleCents,
            coinsuranceCents: line.coinsuranceCents,
            planPaysCents: line.planPaysCents,
            memberOwesCents: line.memberOwesCents,
            denialReason: line.denialReason,
          },
        });
      }
      await tx.accumulator.update({
        where: { memberId_planYear: { memberId: claim.memberId, planYear } },
        data: result.accumulators,
      });
      await transition(
        tx,
        claimId,
        'IN_REVIEW',
        result.denied ? 'DENIED' : 'APPROVED',
        actor,
        note,
        {
          denialReason: result.denialReason,
          totalAllowedCents: result.totals.allowedCents,
          totalPlanPaysCents: result.totals.planPaysCents,
          totalMemberOwesCents: result.totals.memberOwesCents,
        },
      );
    });
    return this.get(claimId);
  }
}
