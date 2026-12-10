#!/usr/bin/env bash
# Downloads Keyline's 8 empty-state icons from 3dicons.co (Vijay Verma, CC0 — free for commercial use,
# no attribution required). "gradient" style + "dynamic" angle so the set matches. Run once from repo root:
#   bash scripts/fetch-3d-icons.sh && git add apps/web/public/3d && git commit -m "Add 3D icons" && git push
set -euo pipefail
OUT="apps/web/public/3d"; mkdir -p "$OUT"
BASE="https://3dicons.sgp1.cdn.digitaloceanspaces.com/v1/dynamic/gradient"
declare -A ICONS=( [home-coin]=money-bag [key]=key [map-pin]=map-pin [envelope]=mail [trophy]=trophy [chart]=chart [calendar]=calender [sparkle]=star )
for name in "${!ICONS[@]}"; do
  curl -fsSL "$BASE/${ICONS[$name]}-dynamic-gradient.png" -o "$OUT/$name.png"
  echo "✓ $name"
done
