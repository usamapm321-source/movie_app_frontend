#!/usr/bin/env bash
# Build and (re)start the movie-app frontend as movie-app-frontend-N from image movie-app-frontend:N.
#
#   deploy/start.sh N              build movie-app-frontend:N from this checkout, stop the running
#                                  movie-app-frontend-* container, start movie-app-frontend-N
#   deploy/start.sh N --no-build   start an image that already exists (used for rollback)
#
# Only touches containers named movie-app-frontend-<number>. Older containers are stopped, not removed,
# so rolling back is `deploy/start.sh <old N> --no-build`. If the new container does not become healthy,
# it is stopped and the previous one is started again.
set -euo pipefail

N="${1:-}"
if ! [[ "$N" =~ ^[0-9]+$ ]]; then
  echo "usage: $0 N [--no-build]   (N = release number, e.g. 2)" >&2
  exit 2
fi
BUILD=1
[[ "${2:-}" == "--no-build" ]] && BUILD=0

IMAGE="movie-app-frontend:$N"
NAME="movie-app-frontend-$N"
BIND="${FRONTEND_BIND:-0.0.0.0:3100}"   # set FRONTEND_BIND=127.0.0.1:3100 when a domain/Caddy fronts it
PORT="${BIND##*:}"
API_UPSTREAM_HOST="host.docker.internal:host-gateway"

cd "$(dirname "$0")/.."

ours() { docker ps -a --format '{{.Names}}' | grep -E '^movie-app-frontend-[0-9]+$' || true; }
running_ours() { docker ps --format '{{.Names}}' | grep -E '^movie-app-frontend-[0-9]+$' || true; }

# The port may only be held by one of our own containers
holder="$(docker ps --filter "publish=$PORT" --format '{{.Names}}' || true)"
if [[ -n "$holder" ]] && ! grep -qE '^movie-app-frontend-[0-9]+$' <<<"$holder"; then
  echo "Port $PORT is published by another container ($holder); refusing to continue." >&2
  exit 1
fi
if [[ -z "$holder" ]] && ss -tlnH "sport = :$PORT" | grep -q .; then
  echo "Port $PORT is in use by a non-Docker process:" >&2
  ss -tlnp "sport = :$PORT" >&2
  exit 1
fi

if [[ "$BUILD" == 1 ]]; then
  echo "==> Building $IMAGE from $(git rev-parse --short HEAD 2>/dev/null || echo 'working tree')"
  docker build --pull -t "$IMAGE" .
elif ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "Image $IMAGE does not exist; run without --no-build." >&2
  exit 1
fi

previous="$(running_ours | grep -vx "$NAME" || true)"
for c in $previous; do
  echo "==> Stopping $c"
  docker stop "$c" >/dev/null
done

if ours | grep -qx "$NAME"; then
  echo "==> Removing old container $NAME"
  docker rm -f "$NAME" >/dev/null
fi

echo "==> Starting $NAME on $BIND"
docker run -d \
  --name "$NAME" \
  --restart unless-stopped \
  --add-host="$API_UPSTREAM_HOST" \
  -p "$BIND:80" \
  --log-opt max-size=10m --log-opt max-file=3 \
  "$IMAGE" >/dev/null

echo -n "==> Waiting for health"
for _ in $(seq 1 30); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$NAME" 2>/dev/null || echo missing)"
  if [[ "$status" == "healthy" ]]; then
    echo " ok"
    docker ps --filter "name=^${NAME}$" --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
    exit 0
  fi
  echo -n "."
  sleep 2
done

echo " FAILED ($status)" >&2
docker logs --tail 50 "$NAME" >&2 || true
docker stop "$NAME" >/dev/null || true
for c in $previous; do
  echo "==> Rolling back: starting $c" >&2
  docker start "$c" >/dev/null
done
exit 1
