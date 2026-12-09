# Keyline on AWS (when the VPS is outgrown)

Move when any of these is true: more than ~300 agents, a brokerage asks for SOC 2 / an uptime SLA,
or the VPS runs above 70% CPU or memory most days.

## Target (ca-central-1, Montréal)

```
Cloudflare (WAF, DDoS, CDN, Cloudflare for SaaS custom hostnames)
  → ALB (ACM certificate)
    → ECS Fargate: web (2+ tasks), worker (1+ tasks, scaled on queue depth)
      → RDS PostgreSQL 16 + PostGIS (Multi-AZ, 35-day PITR, cross-region snapshot copy)
      → ElastiCache Redis 7
      → S3 (PDFs, uploads, backups) · Secrets Manager · CloudWatch
```

Separate AWS accounts for **staging** and **production** (AWS Organizations), all infrastructure in Terraform,
deploys through GitHub Actions with a manual approval step before production.

## What changes in the app

Nothing in the code. Only settings:

| Setting | VPS | AWS |
|---|---|---|
| `DATABASE_URL` | `db:5432` | RDS endpoint (still the `keyline_app` role) |
| `REDIS_URL` | `redis:6379` | ElastiCache endpoint (TLS) |
| Custom domains | Caddy on-demand TLS | Cloudflare for SaaS; the app calls Cloudflare's API when a domain is added |
| Secrets | `.env` | Secrets Manager, injected into ECS tasks |
| Migrations | `migrate` service | One-off ECS task before each deploy, same `migrate.sh` |

## Move-over steps

1. `terraform apply` the production stack (empty database).
2. Run the migrate task once against RDS.
3. On the VPS: `keyline backup`, then `pg_restore` that dump into RDS.
4. Deploy the same image tags to ECS; check `/api/health` behind the ALB.
5. Switch DNS in Cloudflare to the ALB. Keep the VPS read-only for 48 hours as a fallback.

Terraform modules to write at that point: `network`, `rds`, `redis`, `ecs-service` (web, worker), `s3`, `secrets`,
`observability`. Not written yet on purpose: build them when the move is planned, against current AWS versions.
