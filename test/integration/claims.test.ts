// Runs the API against a real Postgres. Requires DATABASE_URL and migrated schema
// (`npm run db:migrate`). Wipes all tables before running: never point it at real data.
import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.ts';
import { createDb } from '../../src/db.ts';

const db = createDb();
const app = buildApp(db);

let planId: string;
let memberId: string;
let inNetworkProviderId: string;

async function post(url: string, payload: unknown) {
  return app.inject({
    method: 'POST',
    url,
    payload: payload as object,
    headers: { 'x-actor': 'tester' },
  });
}

beforeAll(async () => {
  await db.$executeRawUnsafe(
    'TRUNCATE "ClaimEvent", "ClaimLine", "Claim", "Accumulator", "Enrollment", "Member", "Plan", "Provider", "ProcedureCode" CASCADE',
  );

  const plan = await post('/plans', {
    code: 'TEST',
    name: 'Test PPO',
    deductibleCents: 50_000,
    outOfPocketMaxCents: 200_000,
    inNetworkCoinsuranceBps: 2_000,
    outNetworkCoinsuranceBps: 4_000,
  });
  expect(plan.statusCode).toBe(201);
  planId = plan.json().id;

  await post('/procedures', { code: '99213', description: 'Office visit', allowedCents: 11_000 });
  await post('/procedures', { code: '73721', description: 'MRI knee', allowedCents: 42_000 });

  const provider = await post('/providers', {
    npi: '1234567890',
    name: 'Test Clinic',
    inNetwork: true,
  });
  inNetworkProviderId = provider.json().id;

  const member = await post('/members', {
    memberNumber: 'T-1',
    firstName: 'Test',
    lastName: 'Member',
    dateOfBirth: '1990-01-01',
  });
  memberId = member.json().id;

  const enrollment = await post(`/members/${memberId}/enrollments`, {
    planId,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
  });
  expect(enrollment.statusCode).toBe(201);
});

afterAll(() => app.close());

describe('health', () => {
  it('reports ok when the database is reachable', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });
});

describe('claim lifecycle', () => {
  it('submits, reviews, adjudicates and pays a claim, updating accumulators', async () => {
    const submitted = await post('/claims', {
      memberId,
      providerId: inNetworkProviderId,
      serviceDate: '2026-03-15',
      lines: [
        { procedureCode: '99213', diagnosisCodes: ['M25.561'], billedCents: 15_000 },
        { procedureCode: '73721', diagnosisCodes: ['M25.561', 'S83.241A'], billedCents: 90_000 },
      ],
    });
    expect(submitted.statusCode).toBe(201);
    const claim = submitted.json();
    expect(claim.status).toBe('SUBMITTED');
    expect(claim.claimNumber).toMatch(/^CLM-20260315-[0-9A-F]{8}$/);
    expect(claim.totalBilledCents).toBe(105_000);

    expect((await post(`/claims/${claim.id}/review`, { actor: 'adjuster-1' })).json().status).toBe(
      'IN_REVIEW',
    );

    const adjudicated = (
      await post(`/claims/${claim.id}/adjudicate`, { actor: 'adjuster-1' })
    ).json();
    // Allowed: $110 + $420 = $530. Deductible $500, then 20% of $30 = $6. Member owes $506.
    expect(adjudicated).toMatchObject({
      status: 'APPROVED',
      totalAllowedCents: 53_000,
      totalMemberOwesCents: 50_600,
      totalPlanPaysCents: 2_400,
    });

    const paid = await post(`/claims/${claim.id}/pay`, { actor: 'payments' });
    expect(paid.json().status).toBe('PAID');

    const member = (await app.inject({ method: 'GET', url: `/members/${memberId}` })).json();
    expect(member.accumulators).toEqual([
      expect.objectContaining({
        planYear: 2026,
        deductibleMetCents: 50_000,
        outOfPocketMetCents: 50_600,
      }),
    ]);

    const events = (await app.inject({ method: 'GET', url: `/claims/${claim.id}/events` })).json();
    expect(events.map((e: { toStatus: string }) => e.toStatus)).toEqual([
      'SUBMITTED',
      'IN_REVIEW',
      'APPROVED',
      'PAID',
    ]);
    expect(events[1].actor).toBe('adjuster-1');
  });

  it('denies a claim for a service date outside the enrollment', async () => {
    const claim = (
      await post('/claims', {
        memberId,
        providerId: inNetworkProviderId,
        serviceDate: '2027-02-01',
        lines: [{ procedureCode: '99213', diagnosisCodes: ['J06.9'], billedCents: 11_000 }],
      })
    ).json();
    await post(`/claims/${claim.id}/review`, { actor: 'adjuster-1' });
    const result = (await post(`/claims/${claim.id}/adjudicate`, { actor: 'adjuster-1' })).json();
    expect(result).toMatchObject({ status: 'DENIED', denialReason: 'COVERAGE_INACTIVE' });
  });

  it('rejects an invalid status change with 409', async () => {
    const claim = (
      await post('/claims', {
        memberId,
        providerId: inNetworkProviderId,
        serviceDate: '2026-04-01',
        lines: [{ procedureCode: '99213', diagnosisCodes: ['J06.9'], billedCents: 11_000 }],
      })
    ).json();
    const res = await post(`/claims/${claim.id}/pay`, { actor: 'payments' });
    expect(res.statusCode).toBe(409);
  });

  it('rejects a malformed claim with 400', async () => {
    const res = await post('/claims', {
      memberId,
      providerId: inNetworkProviderId,
      serviceDate: 'not-a-date',
      lines: [],
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for an unknown claim', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/claims/00000000-0000-4000-8000-000000000000',
    });
    expect(res.statusCode).toBe(404);
  });
});
