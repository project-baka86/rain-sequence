#!/bin/sh
# Locally tagged releases keep Docker Compose restarts on the chosen version.
set -eu
cd "$(dirname "$0")/.."
test -f .env
exec 9>.release.lock
flock -n 9
current=rain-sequence-app:latest
previous=rain-sequence-app:previous
case "${1:-}" in
 rollback) image=$previous; docker image inspect "$previous" >/dev/null ;;
 *) printf '%s\n' "${1:-}" | grep -Eq '^[0-9a-f]{40}$' || { echo "Usage: scripts/release.sh COMMIT_SHA|rollback";exit 2; }
    image="ghcr.io/project-baka86/rain-sequence:$1"
    docker pull "$image";;
esac
export MAI_IMAGE=$current
docker compose config -q
next=$(docker image inspect -f '{{.Id}}' "$image")
active=$(docker compose ps -q app)
if [ -n "$active" ];then
  old=$(docker inspect -f '{{.Image}}' "$active")
  [ "$next" != "$old" ] || exit 0
  sh scripts/backup.sh
  docker tag "$old" "$previous"
fi
docker tag "$next" "$current"
if ! docker compose up -d --no-build --wait --wait-timeout 150;then
  if [ -n "$active" ];then
    docker tag "$old" "$current"
    docker compose up -d --no-build --wait --wait-timeout 150
  fi
  exit 1
fi
