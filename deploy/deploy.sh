#!/usr/bin/env bash
# Runs ON the VPS, called by GitHub Actions as:  sudo -n /opt/mobileshop/deploy.sh <image tag>
# Pulls the new images, restarts the stack (migrations run when the backend starts) and checks
# /health. If the new version is not healthy, it goes back to the previous tag.
set -euo pipefail
cd /opt/mobileshop

TAG="${1:?usage: deploy.sh <image tag>}"
[[ "$TAG" =~ ^[0-9a-f]{7,40}$|^latest$ ]] || { echo "bad tag: $TAG"; exit 1; }
PREV="$(cat .current-tag 2>/dev/null || echo latest)"

run() { IMAGE_TAG="$1" docker compose --env-file .env "${@:2}"; }

healthy() {
  for _ in $(seq 1 30); do
    if docker compose --env-file .env exec -T web wget -qO- http://localhost/health >/dev/null 2>&1; then return 0; fi
    sleep 3
  done
  return 1
}

# Every release has its own tag, so "docker image prune" alone never removed an old one and they
# piled up (2026-12-16, ADR-182). Only this software's two images are touched, never another app's;
# the running version and the one before it (for a rollback) stay. A failure here never fails a deploy.
drop_old_images() {
  local img repo
  for img in $(run "$TAG" config --images backend web 2>/dev/null | grep -E -- '-(backend|web):' || true); do
    repo="${img%:*}"
    docker image ls --format '{{.Repository}}:{{.Tag}}' "$repo" \
      | grep -vxF -e "$repo:$TAG" -e "$repo:$PREV" -e "$repo:latest" -e "$repo:<none>" \
      | while read -r old; do docker image rm "$old" >/dev/null 2>&1 && echo "removed old image $old" || true; done || true
  done
  docker image prune -f >/dev/null 2>&1 || true
}

# how full the server is, in the deploy's log (numbers only, this software's containers only)
usage_report() {
  echo "--- disk"; df -h / | tail -n +1 || true
  echo "--- memory (MB)"; free -m || true
  echo "--- docker"; docker system df || true
  echo "--- our containers"; docker stats --no-stream --format '{{.Name}} cpu={{.CPUPerc}} mem={{.MemUsage}}' $(run "$TAG" ps -q) || true
  echo "--- backups"; du -sh "${BACKUP_DIR:-/opt/mobileshop-backups}" || true
}

# The stack files of this exact version (compose, backup and this script) come from GitHub, so a
# change to them reaches the server with the deploy (2026-10-28: a new setting in docker-compose.yml
# never arrived because only the images were updated). If GitHub cannot be reached, the old files stay.
RAW="https://raw.githubusercontent.com/AbdurRehmanAfzal/mobile-shop-software/$TAG/deploy"
if [ "$TAG" != "latest" ]; then
  for f in docker-compose.yml backup.sh deploy.sh; do
    if curl -fsSL --max-time 20 "$RAW/$f" -o "$f.new"; then
      [ "$f" = docker-compose.yml ] && chmod 644 "$f.new" || chmod 755 "$f.new"
      mv "$f.new" "$f"   # a new file: this running script keeps reading its old copy
    else
      rm -f "$f.new"; echo "could not fetch $f; keeping the old one"
    fi
  done
fi

echo "deploying $TAG (was $PREV)"
# the registry pull sometimes drops mid-blob (TLS/proxy hiccup, 2026-10-30): try up to 4 times
pulled=0
for attempt in 1 2 3 4; do
  if run "$TAG" pull backend web; then pulled=1; break; fi
  echo "pull failed (attempt $attempt), retrying in $((attempt * 15))s..."
  sleep $((attempt * 15))
done
[ "$pulled" = 1 ] || { echo "could not pull images for $TAG; nothing changed"; exit 1; }
run "$TAG" up -d --remove-orphans

if healthy; then
  echo "$TAG" > .current-tag
  drop_old_images || true
  usage_report 2>/dev/null || true
  echo "deploy ok: $TAG"
else
  echo "new version is not healthy; backend log:"
  docker compose --env-file .env logs --tail 80 backend || true
  if [ "$PREV" != "$TAG" ]; then
    echo "rolling back to $PREV"
    run "$PREV" up -d --remove-orphans
  fi
  exit 1
fi
