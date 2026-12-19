// Claim lifecycle: which status changes are allowed.
//
//   SUBMITTED ──► IN_REVIEW ──► APPROVED ──► PAID
//        │             │
//        └─────────────┴──► DENIED

import type { ClaimStatus } from '../../generated/prisma/enums.ts';

const TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  SUBMITTED: ['IN_REVIEW', 'DENIED'],
  IN_REVIEW: ['APPROVED', 'DENIED'],
  APPROVED: ['PAID'],
  DENIED: [],
  PAID: [],
};

export function canTransition(from: ClaimStatus, to: ClaimStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isTerminal(status: ClaimStatus): boolean {
  return TRANSITIONS[status].length === 0;
}
