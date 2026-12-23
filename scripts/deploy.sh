#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
test -f .env || { echo '请先复制 .env.example 为 .env 并填写 DOMAIN'; exit 1; }
domain=$(sed -n 's/^DOMAIN=//p' .env | tail -1)
case "$domain" in ""|mai.example.com|*[!a-zA-Z0-9.-]*) echo '请在 .env 中填写纯域名 DOMAIN'; exit 1;; esac
export DOMAIN="$domain"
chmod 600 .env
docker compose config -q
if [ -n "$(docker compose ps -q app)" ]; then
  docker compose exec -T app node server/backup.mjs
fi
docker compose build app
docker compose up -d --wait --wait-timeout 120
docker compose ps
echo "请检查 https://$DOMAIN/healthz"
