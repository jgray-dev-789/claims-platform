# claims-platform

[![CI](https://github.com/jgray-dev-789/claims-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/jgray-dev-789/claims-platform/actions/workflows/ci.yml)

A healthcare insurance claims API, built as a practice project for CI/CD. It tracks members,
plans, providers and claims, and runs an adjudication engine that works out what the plan pays and
what the member owes. A web console lets an adjuster work the claims queue from a browser.

> **Synthetic data only.** This project is not built to hold real patient data (PHI) and must
> never be given any.

## Stack

TypeScript on Node 26 · Fastify · PostgreSQL with Prisma 7 · Zod · React + Vite (console) · Vitest ·
ESLint + Prettier · GitHub Actions

## Domain

| Concept                      | Meaning                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------- |
| **Plan**                     | Cost-sharing terms: deductible, out-of-pocket max, coinsurance (in and out of network) |
| **Member / Enrollment**      | A person covered by a plan between two dates                                           |
| **Provider**                 | Who delivered the care (identified by NPI), in or out of network                       |
| **Procedure (fee schedule)** | CPT code and the amount the plan recognizes per unit. Unlisted codes are not covered   |
| **Claim / Claim line**       | A bill for one service date; each line is a procedure with ICD-10 diagnosis codes      |
| **Accumulator**              | A member's year-to-date deductible and out-of-pocket spending                          |
| **Claim event**              | Audit trail: who changed a claim's status, and when                                    |

Money is stored as integer cents and rates as basis points (`2000` = 20%), so there is no
floating-point rounding.

### Claim lifecycle

```
SUBMITTED ──► IN_REVIEW ──► APPROVED ──► PAID
     │             │
     └─────────────┴──► DENIED
```

### Adjudication

For each line, in line order ([src/domain/adjudication.ts](src/domain/adjudication.ts)):

1. Deny if the member has no active enrollment on the service date (`COVERAGE_INACTIVE`) or the
   procedure isn't in the fee schedule (`NOT_COVERED`).
2. **Allowed** = the lower of the billed amount and the fee schedule × units.
3. The member pays toward the remaining **deductible** first, then **coinsurance** on the rest.
4. The member's share is capped by the remaining **out-of-pocket max**.
5. The plan pays the allowed amount minus the member's share.

The engine is a pure function with no database access, so it's covered by fast unit tests.

## Running locally

Requires Node 26 and Docker.

```bash
npm install                 # also generates the Prisma client
cp .env.example .env
docker compose up -d        # Postgres on localhost:5432
npm run db:migrate
npm run db:seed             # synthetic plans, providers and members
npm run dev                 # API on http://localhost:3000
npm run dev:web             # console on http://localhost:5173/app/ (calls the API on :3000)
```

`npm run build && npm start` serves the API and the built console together, with the console at
http://localhost:3000/app/.

### With Docker only

The app also runs from its Docker image, with no Node install needed:

```bash
docker compose --profile app up --build   # Postgres, migrations, then the app on http://localhost:8080/app/
```

## Docker images

The [`Dockerfile`](Dockerfile) builds two images from the same source:

| Image                     | Build target | What it does                                                    |
| ------------------------- | ------------ | --------------------------------------------------------------- |
| `claims-platform`         | `app`        | The API and the console. Production dependencies only           |
| `claims-platform-migrate` | `migrate`    | Applies database migrations, then exits. Run it before each app |

They're separate because the Prisma CLI that runs migrations, and everything it pulls in, would
make the app image about 400 MB bigger for something it never uses at runtime.

```bash
docker run --rm -e DATABASE_URL=... ghcr.io/jgray-dev-789/claims-platform-migrate:latest
docker run -p 3000:3000 -e DATABASE_URL=... ghcr.io/jgray-dev-789/claims-platform:latest
```

The app runs as an unprivileged user, has a health check on `/health`, and shuts down cleanly on
`SIGTERM`. Configure it with `DATABASE_URL` and optionally `PORT` (default 3000).

## Web console

An adjuster's view of the API, in [`web/`](web/):

- **Claims**: the queue, filtered by status
- **Claim detail**: lines with the adjudication breakdown (allowed, deductible, coinsurance, plan
  pays, member owes), the audit trail, and buttons for the actions the claim's status allows
- **New claim**: member, provider, service date and lines; warns when a procedure code isn't in the
  fee schedule
- **Members**: enrollments and this year's deductible and out-of-pocket progress
- **Plans & providers**: plans, providers and the fee schedule
- **Documentation** (internal): team docs, starting with AI observability, RAG, span types and
  agent concepts for roadmap step 6. Marked internal; access isn't enforced until there's a login

There's no login yet. The "Acting as" box in the top bar names who is acting, and the API records
that name in each claim's audit trail.

### Try it

With the seed data loaded and the server running (uses `jq`):

```bash
API=localhost:3000
MEMBER=$(curl -s $API/members | jq -r '.[0].id')
PROVIDER=$(curl -s $API/providers | jq -r '.[] | select(.inNetwork) | .id' | head -1)

CLAIM=$(curl -s -X POST $API/claims -H 'content-type: application/json' -H 'x-actor: demo' -d "{
  \"memberId\": \"$MEMBER\", \"providerId\": \"$PROVIDER\", \"serviceDate\": \"2026-06-01\",
  \"lines\": [{\"procedureCode\": \"99214\", \"diagnosisCodes\": [\"J06.9\"], \"billedCents\": 25000}]
}" | jq -r .id)

curl -s -X POST $API/claims/$CLAIM/review     -H 'content-type: application/json' -d '{"actor":"adjuster"}' | jq .status
curl -s -X POST $API/claims/$CLAIM/adjudicate -H 'content-type: application/json' -d '{"actor":"adjuster"}' | jq
curl -s $API/claims/$CLAIM/events | jq
```

### Endpoints

Every status-change endpoint takes `{"actor": "...", "note": "..."}`.

| Method   | Path                        | Purpose                                                          |
| -------- | --------------------------- | ---------------------------------------------------------------- |
| GET      | `/app/`                     | Web console (when built; `/` redirects here)                     |
| GET      | `/health`                   | Liveness and database check (503 if the database is unreachable) |
| POST/GET | `/plans`                    | Create or list plans                                             |
| POST/GET | `/members`                  | Create or list members                                           |
| GET      | `/members/:id`              | Member with enrollments and accumulators                         |
| POST     | `/members/:id/enrollments`  | Enroll a member in a plan                                        |
| POST/GET | `/providers`                | Create or list providers                                         |
| POST/GET | `/procedures`               | Add to or list the fee schedule                                  |
| POST     | `/claims`                   | Submit a claim                                                   |
| GET      | `/claims?status=&memberId=` | List claims                                                      |
| GET      | `/claims/:id`               | Claim with its lines                                             |
| GET      | `/claims/:id/events`        | Audit trail                                                      |
| POST     | `/claims/:id/review`        | SUBMITTED → IN_REVIEW                                            |
| POST     | `/claims/:id/adjudicate`    | IN_REVIEW → APPROVED or DENIED (runs the engine)                 |
| POST     | `/claims/:id/deny`          | Deny manually                                                    |
| POST     | `/claims/:id/pay`           | APPROVED → PAID                                                  |

## Scripts

| Script                                        | What it does                                             |
| --------------------------------------------- | -------------------------------------------------------- |
| `npm run dev`                                 | Start the API with reload on change                      |
| `npm run dev:web`                             | Start the console with hot reload (needs `npm run dev`)  |
| `npm run build` / `npm start`                 | Build the API to `dist/` and the console to `web/dist/`  |
| `npm run lint` / `typecheck` / `format:check` | Static checks (all run in CI)                            |
| `npm test`                                    | Unit tests, no database needed                           |
| `npm run test:integration`                    | API tests against Postgres. **Wipes the database first** |
| `npm run db:migrate` / `db:seed`              | Apply migrations / load synthetic data                   |

## CI/CD

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and every push
to `main`:

- **checks**: format, lint, typecheck (server and console), unit tests, build
- **integration**: starts a Postgres service container, applies migrations, runs the API tests

[`.github/workflows/image.yml`](.github/workflows/image.yml) builds both Docker images and
smoke-tests them against Postgres (migrate, start, check `/health`, the API and the console). On
`main` it then pushes them to GitHub Container Registry, tagged `sha-<commit>` and `latest`.

### How changes land on `main`

`main` is protected by a repository ruleset: no direct pushes, force pushes or deletion. Every
change goes through a pull request, and both CI jobs must pass on a branch that's up to date with
`main` before it can merge. PRs are squash-merged and the branch is deleted afterwards.

```bash
git switch -c my-change
# ...commit...
git push -u origin my-change
gh pr create --fill
gh pr merge --auto --squash   # merges by itself once CI passes
```

Roadmap:

1. ✅ PR checks and integration tests
2. ✅ Branch protection on `main` (require CI to pass)
3. ✅ Docker image built and pushed to GitHub Container Registry
4. Dependabot, CodeQL, image vulnerability scanning
5. Deploy to staging automatically, production with manual approval
6. OpenTelemetry tracing and AI features (claim summaries, denial explanations)
