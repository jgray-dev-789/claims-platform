// API response shapes as JSON (dates arrive as ISO strings).

export const STATUSES = ['SUBMITTED', 'IN_REVIEW', 'APPROVED', 'DENIED', 'PAID'] as const;
export type ClaimStatus = (typeof STATUSES)[number];

export interface MemberRef {
  id: string;
  memberNumber: string;
  firstName: string;
  lastName: string;
}

export interface ProviderRef {
  id: string;
  npi: string;
  name: string;
  inNetwork: boolean;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  deductibleCents: number;
  outOfPocketMaxCents: number;
  inNetworkCoinsuranceBps: number;
  outNetworkCoinsuranceBps: number;
}

export interface Member extends MemberRef {
  dateOfBirth: string;
}

export interface MemberDetail extends Member {
  enrollments: {
    id: string;
    startDate: string;
    endDate: string | null;
    plan: Plan;
  }[];
  accumulators: { planYear: number; deductibleMetCents: number; outOfPocketMetCents: number }[];
}

export interface Procedure {
  code: string;
  description: string;
  allowedCents: number;
}

export interface Claim {
  id: string;
  claimNumber: string;
  serviceDate: string;
  status: ClaimStatus;
  denialReason: string | null;
  totalBilledCents: number;
  totalAllowedCents: number | null;
  totalPlanPaysCents: number | null;
  totalMemberOwesCents: number | null;
  submittedAt: string;
  updatedAt: string;
  member: MemberRef;
  provider: ProviderRef;
}

export interface ClaimLine {
  id: string;
  lineNumber: number;
  procedureCode: string;
  diagnosisCodes: string[];
  units: number;
  billedCents: number;
  allowedCents: number | null;
  deductibleCents: number | null;
  coinsuranceCents: number | null;
  planPaysCents: number | null;
  memberOwesCents: number | null;
  denialReason: string | null;
}

export interface ClaimDetail extends Claim {
  lines: ClaimLine[];
}

export interface ClaimEvent {
  id: string;
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus;
  actor: string;
  note: string | null;
  createdAt: string;
}
