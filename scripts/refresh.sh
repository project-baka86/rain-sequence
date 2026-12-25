#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
exec 9>.release.lock
flock -n 9
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/server" "$tmp/src"
cp -R scripts shared package.json "$tmp/"
cp server/charts.ts "$tmp/server/"
(
 cd "$tmp"
 node scripts/catalog.ts
 node scripts/preview-index.ts
 node scripts/fit.mjs
 if [ "${UPDATE_AXES:-0}" = 1 ];then python3 scripts/axes.py 380;fi
)
for f in server/songs.json src/preview-index.json src/fit.json src/inactive.json src/axes.json; do
 if [ -s "$tmp/$f" ];then cp "$tmp/$f" "$f.next"; mv "$f.next" "$f";fi
done
if [ "${DEPLOY_REFRESH:-0}" = 1 ];then sh scripts/deploy.sh;fi
