// Seeds a small synthetic dataset: plans, a fee schedule, providers and members.
// Every name and identifier here is made up.
import 'dotenv/config';
import { createDb } from '../src/db.ts';

const db = createDb();

const plans = [
  {
    code: 'BRONZE',
    name: 'Bronze PPO',
    deductibleCents: 600_000,
    outOfPocketMaxCents: 900_000,
    inNetworkCoinsuranceBps: 4_000,
    outNetworkCoinsuranceBps: 6_000,
  },
  {
    code: 'SILVER',
    name: 'Silver PPO',
    deductibleCents: 300_000,
    outOfPocketMaxCents: 700_000,
    inNetworkCoinsuranceBps: 2_000,
    outNetworkCoinsuranceBps: 4_000,
  },
  {
    code: 'GOLD',
    name: 'Gold PPO',
    deductibleCents: 100_000,
    outOfPocketMaxCents: 400_000,
    inNetworkCoinsuranceBps: 1_000,
    outNetworkCoinsuranceBps: 3_000,
  },
];

const procedures = [
  {
    code: '99213',
    description: 'Office visit, established patient, low complexity',
    allowedCents: 11_000,
  },
  {
    code: '99214',
    description: 'Office visit, established patient, moderate complexity',
    allowedCents: 16_500,
  },
  {
    code: '85025',
    description: 'Complete blood count (CBC) with differential',
    allowedCents: 1_100,
  },
  { code: '80053', description: 'Comprehensive metabolic panel', allowedCents: 1_500 },
  { code: '71046', description: 'Chest X-ray, 2 views', allowedCents: 4_500 },
  {
    code: '73721',
    description: 'MRI, lower extremity joint, without contrast',
    allowedCents: 42_000,
  },
  { code: '29881', description: 'Knee arthroscopy with meniscectomy', allowedCents: 210_000 },
];

const providers = [
  { npi: '1000000001', name: 'Maple Street Family Medicine', inNetwork: true },
  { npi: '1000000002', name: 'Riverside Imaging Center', inNetwork: true },
  { npi: '1000000003', name: 'Summit Orthopedic Surgery', inNetwork: false },
];

const members = [
  {
    memberNumber: 'M-0001',
    firstName: 'Avery',
    lastName: 'Testcase',
    dateOfBirth: new Date('1985-04-12'),
    plan: 'SILVER',
  },
  {
    memberNumber: 'M-0002',
    firstName: 'Jordan',
    lastName: 'Sample',
    dateOfBirth: new Date('1972-11-30'),
    plan: 'GOLD',
  },
  {
    memberNumber: 'M-0003',
    firstName: 'Riley',
    lastName: 'Example',
    dateOfBirth: new Date('1999-07-04'),
    plan: 'BRONZE',
  },
];

for (const p of plans) await db.plan.upsert({ where: { code: p.code }, create: p, update: p });
for (const p of procedures)
  await db.procedureCode.upsert({ where: { code: p.code }, create: p, update: p });
for (const p of providers)
  await db.provider.upsert({ where: { npi: p.npi }, create: p, update: p });

for (const { plan, ...m } of members) {
  const member = await db.member.upsert({
    where: { memberNumber: m.memberNumber },
    create: m,
    update: m,
  });
  const planRow = await db.plan.findUniqueOrThrow({ where: { code: plan } });
  const existing = await db.enrollment.findFirst({ where: { memberId: member.id } });
  if (!existing) {
    await db.enrollment.create({
      data: { memberId: member.id, planId: planRow.id, startDate: new Date('2026-01-01') },
    });
  }
}

console.log(
  `Seeded ${plans.length} plans, ${procedures.length} procedures, ${providers.length} providers, ${members.length} members`,
);
await db.$disconnect();
