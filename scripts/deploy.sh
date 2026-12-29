#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
test -f .env || { echo '请先复制 .env.example 为 .env 并填写 DOMAIN'; exit 1; }
domain=$(sed -n 's/^DOMAIN=//p' .env | tail -1)
case "$domain" in ""|mai.example.com|*[!a-zA-Z0-9.-]*) echo '请在 .env 中填写纯域名 DOMAIN'; exit 1;; esac
export DOMAIN="$domain"
exec 9>.release.lock
flock -n 9 || { echo '已有发布任务运行中'; exit 1; }
chmod 600 .env
docker compose config -q
docker compose build app
if [ -n "$(docker compose ps -q app)" ]; then
  docker compose exec -T app node server/backup.mjs
fi
docker compose up -d --wait --wait-timeout 120
expected=$(sed -n 's/^  "version": "\([^"]*\)",/\1/p' package.json)
docker compose exec -T app node --input-type=module - "$expected" <<'JS'
const base = "http://127.0.0.1:3000";
const expected = process.argv[2];
const health = await (await fetch(base+"/healthz")).json();
const index = await (await fetch(base)).text();
if (!health.ok || health.version !== expected || !index.includes('name="application-version" content="' + expected + '"'))
  throw Error("Deployment version mismatch");
console.log("Quartz", expected, "ready");
JS
docker compose ps
echo "请检查 https://$DOMAIN/healthz"
