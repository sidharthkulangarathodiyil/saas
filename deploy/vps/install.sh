#!/usr/bin/env bash
# Keyline one-command VPS install (Ubuntu 22.04/24.04 or Debian 12).
#   curl -fsSL https://get.keyline.ca | sudo bash
# or, from a clone of the repo:
#   sudo ./deploy/vps/install.sh
# Non-interactive: set APP_DOMAIN and ACME_EMAIL (and any API keys) in the environment first.
set -euo pipefail

KEYLINE_DIR=${KEYLINE_DIR:-/opt/keyline}
KEYLINE_REPO=${KEYLINE_REPO:-https://github.com/YOUR_ORG/keyline.git}
KEYLINE_REF=${KEYLINE_REF:-main}

say()  { printf '\033[1;35m▸\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "Run as root (sudo)."
. /etc/os-release
case "$ID" in ubuntu|debian) ;; *) fail "Ubuntu or Debian only (found $ID)." ;; esac

mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
[ "$mem_mb" -ge 3500 ] || fail "Needs at least 4 GB RAM (found ${mem_mb} MB). 8 GB recommended."

say "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git openssl ufw unattended-upgrades >/dev/null
if ! command -v docker >/dev/null; then
  say "Installing Docker"
  curl -fsSL https://get.docker.com | sh >/dev/null
fi
systemctl enable --now docker >/dev/null

# Code: use this clone if we're inside one, otherwise clone.
here=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)
if [ -n "$here" ] && [ -f "$here/docker-compose.yml" ] && [ -d "$here/../../packages" ]; then
  KEYLINE_DIR=$(cd "$here/../.." && pwd)
elif [ ! -d "$KEYLINE_DIR/.git" ]; then
  say "Downloading Keyline to $KEYLINE_DIR"
  git clone --depth 1 --branch "$KEYLINE_REF" "$KEYLINE_REPO" "$KEYLINE_DIR"
fi
cd "$KEYLINE_DIR/deploy/vps"

ask() { # ask VAR "Question" [secret]
  local var=$1 q=$2 cur=${!1:-}
  if [ -n "$cur" ]; then return; fi
  if [ ! -t 0 ] && [ ! -r /dev/tty ]; then fail "$var is required (set it in the environment)."; fi
  if [ "${3:-}" = secret ]; then read -rsp "$q: " cur </dev/tty; echo; else read -rp "$q: " cur </dev/tty; fi
  printf -v "$var" '%s' "$cur"
}
gen() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 40; }

if [ ! -f .env ]; then
  say "A few questions (press Enter to skip optional keys; add them later in $KEYLINE_DIR/deploy/vps/.env)"
  ask APP_DOMAIN "Domain for Keyline (e.g. app.keyline.ca)"
  ask ACME_EMAIL "Email for HTTPS certificate notices"
  [[ "$APP_DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || fail "That doesn't look like a domain: $APP_DOMAIN"
  for k in EMAIL_PROVIDER_API_KEY STRIPE_SECRET_KEY GOOGLE_MAPS_API_KEY; do
    [ -n "${!k:-}" ] || { [ -r /dev/tty ] && read -rsp "$k (optional): " "$k" </dev/tty && echo; } || true
  done
  umask 077
  sed -e "s|^APP_DOMAIN=.*|APP_DOMAIN=$APP_DOMAIN|" \
      -e "s|^ACME_EMAIL=.*|ACME_EMAIL=$ACME_EMAIL|" \
      -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(gen)|" \
      -e "s|^APP_DB_PASSWORD=.*|APP_DB_PASSWORD=$(gen)|" \
      -e "s|^WORKER_DB_PASSWORD=.*|WORKER_DB_PASSWORD=$(gen)|" \
      -e "s|^ADMIN_DB_PASSWORD=.*|ADMIN_DB_PASSWORD=$(gen)|" \
      -e "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$(gen)|" \
      -e "s|^AUTH_SECRET=.*|AUTH_SECRET=$(gen)$(gen)|" \
      -e "s|^EMAIL_PROVIDER_API_KEY=.*|EMAIL_PROVIDER_API_KEY=${EMAIL_PROVIDER_API_KEY:-}|" \
      -e "s|^STRIPE_SECRET_KEY=.*|STRIPE_SECRET_KEY=${STRIPE_SECRET_KEY:-}|" \
      -e "s|^GOOGLE_MAPS_API_KEY=.*|GOOGLE_MAPS_API_KEY=${GOOGLE_MAPS_API_KEY:-}|" \
      .env.example > .env
  chmod 600 .env
  say "Settings saved to $KEYLINE_DIR/deploy/vps/.env (secrets generated)"
else
  say "Using existing settings in .env"
fi
set -a; . ./.env; set +a

say "Firewall: allowing SSH, HTTP and HTTPS only"
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null
ufw --force enable >/dev/null

say "Building Keyline (first time takes a few minutes)"
docker compose build --pull
say "Starting Keyline"
docker compose up -d

say "Waiting for Keyline to be healthy"
for i in $(seq 1 90); do
  if docker compose exec -T web wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
[ "${ok:-}" = 1 ] || { docker compose logs --tail 50 web; fail "Keyline didn't start. Logs above."; }

install -m 755 "$KEYLINE_DIR/deploy/vps/keyline" /usr/local/bin/keyline
cat > /etc/cron.d/keyline <<CRON
# Keyline nightly backup (03:15 server time)
15 3 * * * root /usr/local/bin/keyline backup >> /var/log/keyline-backup.log 2>&1
CRON

ip=$(curl -fsS -4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
cat <<DONE

  ✓ Keyline is running.

  1. Point your DNS:   $APP_DOMAIN  →  A record  →  $ip
     (HTTPS switches on by itself within a minute of DNS working.)
  2. Open:             https://$APP_DOMAIN
  3. Add API keys any time in $KEYLINE_DIR/deploy/vps/.env, then run:  keyline restart
  4. Set BACKUP_S3_* in .env so nightly backups leave this server.

  Commands: keyline status | logs | update | backup | restore <file> | restart

DONE
