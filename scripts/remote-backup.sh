#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
: "${AGE_RECIPIENT:?Set age public recipient}" "${BACKUP_REMOTE:?Set SSH destination host:path/}"
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
name=$(sh scripts/backup.sh)
printf '%s\n' "$name" | grep -Eq '^[0-9T.Z-]+$'
docker compose exec -T app tar -C /app/backups -cf - "$name" >"$tmp/snapshot.tar"
age -r "$AGE_RECIPIENT" -o "$tmp/$name.tar.age" "$tmp/snapshot.tar"
scp -o BatchMode=yes -o StrictHostKeyChecking=yes "$tmp/$name.tar.age" "$BACKUP_REMOTE"
