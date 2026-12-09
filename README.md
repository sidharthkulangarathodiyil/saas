# Keyline

Renewal, equity and consent radar for Canadian REALTORS®. Read the plan first: [`docs/PLAN.md`](docs/PLAN.md).

## Status

| Part | State |
|---|---|
| `packages/core` | Implemented. 63 tests passing (run with Node 22: `node --import <ts-resolver> --test test/*.test.ts` or `npx tsx --test`). New: roles and permissions, SMS STOP/START (English and French), sending health and warm-up, merging people (a "no" always wins), home-sold next steps, Canadian sales tax and failed-payment states, area report stats and summary sentence, value questions, auto-report rules. Canadian mortgage maths, renewal and equity estimates, CASL/DNCL rules, scoring, Radar summary, CSV import, IDX/VOW display policy, RESO mapping, address matching, ownership reconciliation, listing events, comparable-sales valuation, multi-source value view, market temperature, purchasing power (stress test), equity explorer, rent estimate, opportunity lists, monthly digest builder. |
| `packages/data-sources` | RESO Web API incremental sync client. 1 test passing. |
| `packages/db` | Migrations 0001–0005 apply cleanly on PostgreSQL 16 through `deploy/vps/scripts/migrate.sh` (row-level security and checks tested). 0004 custom domains; 0005 offices, team roles, invites, board agreements, auto reports, saved searches, one-report-per-month guard, sending health, merges, home-sold steps, contact transfers. `0002_postgis.sql` for production. |
| `packages/ml` | Panel labelling, calibrated gradient-boosting model, metrics. 2 tests passing on synthetic data. |
| `apps/worker` | Job outlines; `digest-send.ts` has the real consent-gated send logic (typechecks against core). |
| `apps/radar-web` | **Phase 1 Radar Report: working.** Browser-only page (file never uploaded) bundled with packages/core. `ESBUILD=<path> node build.mjs` writes `dist/index.html`. |
| `apps/dashboard` | **Agent dashboard: working React app on sample data.** Today's call list (legal channel per contact, drafts, outcomes with undo), opportunity lists, renewal timeline, consent centre (log consent, queue postcards), alerts, contact detail panel. All numbers come from packages/core. Build: `ESBUILD_PKG=<esbuild> NODE_DEPS=<node_modules> node build.mjs`. Next: swap `data/sample.ts` for API calls. |
| `apps/web` | Route outlines with responsibilities. Docker image (Next.js standalone), `/api/health`, `/api/tls-check`. |
| `deploy/vps` | **One-command VPS install**: Docker Compose (web, worker, PostGIS, Redis, Caddy), migration runner with a non-owner app role (tested on PostgreSQL 16), `keyline` command for status, logs, update, backup (off-site to S3-compatible storage), restore. |
| `deploy/aws` | Move-over plan to ECS Fargate + RDS + ElastiCache + Cloudflare, Montréal region. |

## Deploy

See [`deploy/README.md`](deploy/README.md). VPS today: `sudo ./deploy/vps/install.sh`.

## Design system

`design-system/`: Keyline's tokens (white theme, Poppins, magenta-orange-violet gradient), brand guide and component patterns, including the orb assistant and print door hanger/postcard. All app screens follow it.

## Run the tests

```bash
# TypeScript core (Node 22+)
cd packages/core
npx tsx --test test/*.test.ts
npx tsc -p tsconfig.json --noEmit

# ML (Python 3.11+)
cd packages/ml
pip install -e ".[dev]"
python -m pytest -q

# Feed client (build core first so @keyline/core resolves)
cd packages/core && npx tsc -p tsconfig.json && cd ../data-sources
npx tsx --test test/*.test.ts

# Database (PostgreSQL 16)
psql "$DATABASE_URL" -f packages/db/migrations/0001_init.sql
psql "$DATABASE_URL" -f packages/db/migrations/0003_feeds.sql
```

## Rules for contributors

1. Business rules live in `packages/core` as pure functions with tests. Apps call them; they never re-implement them.
2. Every email/SMS send goes through `cemPermission`. Every call list item goes through `callPermission`. No exceptions.
3. Every estimate stores its method, inputs and as-of date, and is shown as a range with a confidence level.
4. Every feed-derived value passes `canShow` before display. Use feed data in models only where the agreement allows. Record every data source in `data_licences` and `feed_policies`.
6. Never scrape third-party sites for estimates or data.
5. The compliance logic encodes our reading of CASL and CRTC rules. Counsel must review changes to `packages/core/src/compliance`.
