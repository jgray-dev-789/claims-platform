import type { FastifyInstance } from 'fastify';
import type { ClaimsService } from '../claims/service.ts';
import { actorBody, idParams, listClaimsQuery, submitClaimBody } from '../schemas.ts';

// Until authentication exists, the caller identifies itself in the X-Actor header.
function actorOf(headers: Record<string, unknown>): string {
  const value = headers['x-actor'];
  return typeof value === 'string' && value.length > 0 ? value : 'anonymous';
}

export function claimRoutes(app: FastifyInstance, claims: ClaimsService): void {
  app.post('/claims', async (req, reply) => {
    const claim = await claims.submit(submitClaimBody.parse(req.body), actorOf(req.headers));
    return reply.code(201).send(claim);
  });

  app.get('/claims', (req) => claims.list(listClaimsQuery.parse(req.query)));

  app.get('/claims/:id', (req) => claims.get(idParams.parse(req.params).id));

  app.get('/claims/:id/events', (req) => claims.events(idParams.parse(req.params).id));

  const actions = {
    review: claims.startReview.bind(claims),
    adjudicate: claims.adjudicate.bind(claims),
    deny: claims.deny.bind(claims),
    pay: claims.markPaid.bind(claims),
  };
  for (const [name, action] of Object.entries(actions)) {
    app.post(`/claims/:id/${name}`, (req) => {
      const { id } = idParams.parse(req.params);
      const { actor, note } = actorBody.parse(req.body ?? { actor: actorOf(req.headers) });
      return action(id, actor, note);
    });
  }
}
