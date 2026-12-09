# Deploying Keyline

Keyline ships as two Docker images (`web`, `worker`) plus PostgreSQL 16 + PostGIS and Redis 7.
The same images run in both places below. Only the wiring around them changes.

| | **VPS (now)** | **AWS (later)** |
|---|---|---|
| Install | `sudo ./deploy/vps/install.sh` | Terraform (see `aws/README.md`) |
| Containers | Docker Compose | ECS Fargate |
| Database | PostGIS container + nightly `pg_dump` off-site | RDS PostgreSQL, Multi-AZ, PITR |
| Queue | Redis container | ElastiCache Redis |
| HTTPS + custom domains | Caddy (on-demand TLS, checked by `/api/tls-check`) | ALB + Cloudflare for SaaS |
| Canada | OVHcloud Beauharnois or DigitalOcean Toronto | AWS ca-central-1 (Montréal) |

## VPS quick start

Server: Ubuntu 24.04, **4 vCPU / 8 GB RAM / 80 GB SSD** minimum for ~100 agents. Use a Canadian region.

```bash
git clone https://github.com/YOUR_ORG/keyline.git /opt/keyline
sudo /opt/keyline/deploy/vps/install.sh
```

The installer: checks the server, installs Docker, asks for your domain and email, generates all passwords,
turns on the firewall (22/80/443 only), builds and starts everything, runs database migrations,
installs the `keyline` command and a nightly backup at 03:15.

Then point DNS (`A` record) at the server. HTTPS turns on by itself.

### Day-to-day

```bash
keyline status            # containers + health
keyline logs web          # follow logs (web | worker | caddy | db | redis)
keyline update            # backup → pull → build → migrate → restart
keyline backup            # database dump; copied off-site if BACKUP_S3_* is set
keyline restore <file>    # takes a safety backup first, then restores
keyline restart           # after changing API keys in .env
keyline psql              # database shell (owner)
```

Optional monitoring: `docker compose --profile monitoring up -d uptime` then open an SSH tunnel to port 3001.

### How it is secured

- PostgreSQL and Redis sit on an internal Docker network with no internet route and no published ports.
- The app connects as `keyline_app`, which is **not** the table owner and has `NOBYPASSRLS`,
  so row-level security isolates every brokerage and agent. Migrations run as `keyline_owner`.
- Secrets live only in `deploy/vps/.env` (mode 600), generated at install.
- Custom-domain certificates are issued only for hostnames marked `active` in `custom_domains`.
  `/api/tls-check` is reachable by Caddy only; the public gets 404.
- Containers run as non-root users. Unattended security upgrades are installed on the host.

### Before real clients

1. Set `BACKUP_S3_*` (Cloudflare R2, Backblaze B2, OVH Object Storage or AWS S3, in Canada).
2. Test a restore on a second server: `keyline restore <file>`. A backup that was never restored is not a backup.
3. Add `SENTRY_DSN` and turn on the Uptime Kuma check for `https://<domain>/api/health`.
4. Commit `pnpm-lock.yaml` so builds are repeatable (the Dockerfiles use it when present).

## Moving to AWS

See `aws/README.md`. The move is: restore the latest dump into RDS, point the same images at it,
switch DNS. Target downtime under 30 minutes.
