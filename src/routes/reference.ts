// Members, plans, enrollments, providers and the fee schedule.
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.ts';
import { NotFoundError } from '../errors.ts';
import {
  createEnrollmentBody,
  createMemberBody,
  createPlanBody,
  createProcedureBody,
  createProviderBody,
  idParams,
} from '../schemas.ts';

export function referenceRoutes(app: FastifyInstance, db: Db): void {
  app.post('/plans', async (req, reply) => {
    const plan = await db.plan.create({ data: createPlanBody.parse(req.body) });
    return reply.code(201).send(plan);
  });

  app.get('/plans', () => db.plan.findMany({ orderBy: { code: 'asc' } }));

  app.post('/members', async (req, reply) => {
    const member = await db.member.create({ data: createMemberBody.parse(req.body) });
    return reply.code(201).send(member);
  });

  app.get('/members', () => db.member.findMany({ orderBy: { memberNumber: 'asc' }, take: 100 }));

  app.get('/members/:id', async (req) => {
    const { id } = idParams.parse(req.params);
    const member = await db.member.findUnique({
      where: { id },
      include: { enrollments: { include: { plan: true } }, accumulators: true },
    });
    if (!member) throw new NotFoundError('Member', id);
    return member;
  });

  app.post('/members/:id/enrollments', async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = createEnrollmentBody.parse(req.body);
    const [member, plan] = await Promise.all([
      db.member.findUnique({ where: { id }, select: { id: true } }),
      db.plan.findUnique({ where: { id: body.planId }, select: { id: true } }),
    ]);
    if (!member) throw new NotFoundError('Member', id);
    if (!plan) throw new NotFoundError('Plan', body.planId);
    const enrollment = await db.enrollment.create({
      data: { memberId: id, planId: body.planId, startDate: body.startDate, endDate: body.endDate },
    });
    return reply.code(201).send(enrollment);
  });

  app.post('/providers', async (req, reply) => {
    const provider = await db.provider.create({ data: createProviderBody.parse(req.body) });
    return reply.code(201).send(provider);
  });

  app.get('/providers', () => db.provider.findMany({ orderBy: { name: 'asc' } }));

  app.post('/procedures', async (req, reply) => {
    const body = createProcedureBody.parse(req.body);
    const procedure = await db.procedureCode.upsert({
      where: { code: body.code },
      create: body,
      update: body,
    });
    return reply.code(201).send(procedure);
  });

  app.get('/procedures', () => db.procedureCode.findMany({ orderBy: { code: 'asc' } }));
}
