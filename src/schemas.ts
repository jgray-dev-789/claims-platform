// Request body validation. Money is accepted as integer cents.
import { z } from 'zod';

const cents = z.int().nonnegative();
const bps = z.int().min(0).max(10_000);
const isoDate = z.iso.date().transform((s) => new Date(`${s}T00:00:00Z`));

export const createPlanBody = z
  .object({
    code: z.string().min(1).max(32),
    name: z.string().min(1).max(200),
    deductibleCents: cents,
    outOfPocketMaxCents: cents,
    inNetworkCoinsuranceBps: bps,
    outNetworkCoinsuranceBps: bps,
  })
  .refine((p) => p.outOfPocketMaxCents >= p.deductibleCents, {
    message: 'outOfPocketMaxCents must be at least deductibleCents',
    path: ['outOfPocketMaxCents'],
  });

export const createMemberBody = z.object({
  memberNumber: z.string().min(1).max(32),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  dateOfBirth: isoDate,
});

export const createEnrollmentBody = z
  .object({
    planId: z.uuid(),
    startDate: isoDate,
    endDate: isoDate.optional(),
  })
  .refine((e) => !e.endDate || e.endDate >= e.startDate, {
    message: 'endDate must not be before startDate',
    path: ['endDate'],
  });

export const createProviderBody = z.object({
  npi: z.string().regex(/^\d{10}$/, 'NPI must be 10 digits'),
  name: z.string().min(1).max(200),
  inNetwork: z.boolean(),
});

export const createProcedureBody = z.object({
  code: z.string().regex(/^[0-9A-Z]{5}$/, 'CPT code must be 5 characters'),
  description: z.string().min(1).max(300),
  allowedCents: cents,
});

const icd10 = z.string().regex(/^[A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$/, 'invalid ICD-10 code');

export const submitClaimBody = z.object({
  memberId: z.uuid(),
  providerId: z.uuid(),
  serviceDate: isoDate,
  lines: z
    .array(
      z.object({
        procedureCode: z.string().min(1).max(10),
        diagnosisCodes: z.array(icd10).min(1).max(12),
        units: z.int().min(1).max(999).default(1),
        billedCents: cents,
      }),
    )
    .min(1)
    .max(50),
});

export const listClaimsQuery = z.object({
  status: z.enum(['SUBMITTED', 'IN_REVIEW', 'APPROVED', 'DENIED', 'PAID']).optional(),
  memberId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const actorBody = z.object({
  actor: z.string().min(1).max(100),
  note: z.string().max(1000).optional(),
});

export const idParams = z.object({ id: z.uuid() });
