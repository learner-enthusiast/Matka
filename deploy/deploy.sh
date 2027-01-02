#!/bin/bash
# Deploys one commit of main. Lives beside compose.yaml and .env.prod on the
# server, with the clone in ./repo.
#   deploy.sh COMMIT [--force]    --force also applies a changed .env.prod
# GitHub's SSH key may run only this script, and names only a commit.
# Its output is public on GitHub, so details stay in ./logs.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

sha=${1:-${SSH_ORIGINAL_COMMAND:-}}
force=${2:-}
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo "Name one full commit"; exit 2; }

exec 9>.deploy.lock
flock -w 1800 9 || { echo "Another deployment is still running"; exit 1; }
umask 077
mkdir -p logs
log=logs/$(date +%Y%m%d-%H%M%S)-${sha:0:7}.log
compose=(docker compose --env-file .env.prod)
services=(server web worker)
files=(compose.yaml Dockerfile migrate.mjs)
say() { echo "$*" | tee -a "$log"; }

git -C repo fetch -q origin main
git -C repo merge-base --is-ancestor "$sha" origin/main 2>>"$log" ||
  { say "${sha:0:7} is not on main"; exit 2; }

deployed=$(cat .deployed 2>/dev/null || true)
if [[ $deployed && $force != --force ]]; then
  if git -C repo merge-base --is-ancestor "$sha" "$deployed"; then
    say "${sha:0:7} or something newer is already deployed"
    exit 0
  fi
  if git -C repo diff --quiet "$deployed" "$sha" -- . \
    ':!graphify-out' ':!docs' ':!plan' ':!*.md'; then
    say "Only documents changed, nothing to deploy"
    exit 0
  fi
fi

say "Deploying ${sha:0:7}"
before=$(git -C repo rev-parse HEAD)
rm -rf .previous && mkdir .previous
for file in "${files[@]}"; do [[ ! -f $file ]] || cp -p "$file" .previous/; done
old=()
for service in "${services[@]}"; do
  id=$(docker image inspect -f '{{.Id}}' "matka-$service:previous" 2>/dev/null || true)
  [[ ! $id ]] || old+=("$id")
  docker image tag "matka-$service:local" "matka-$service:previous" 2>>"$log" || true
done

restore() {
  git -C repo checkout -q -B main "$before"
  cp -p .previous/* . 2>/dev/null || true
  for service in "${services[@]}"; do
    docker image tag "matka-$service:previous" "matka-$service:local" 2>>"$log" || true
  done
}
fail() {
  say "FAILED: $1. Details: $log on the server"
  restore
  if [[ ${2:-} == restart ]]; then
    if "${compose[@]}" up -d --no-build --wait --wait-timeout 120 >>"$log" 2>&1; then
      say "The previous version is running again"
    else
      say "The previous version did NOT start again"
    fi
  else
    say "The running version was not touched"
  fi
  exit 1
}

git -C repo checkout -q -B main "$sha"
if [[ -d repo/deploy ]]; then
  for file in "${files[@]}"; do cp "repo/deploy/$file" "$file"; done
fi
"${compose[@]}" config -q >>"$log" 2>&1 || fail "invalid settings"

# One at a time: together they could use up the memory of a small server.
for service in "${services[@]}"; do
  say "Building $service"
  "${compose[@]}" --progress plain build "$service" >>"$log" 2>&1 ||
    fail "$service did not build"
done

say "Applying migrations"
"${compose[@]}" run --rm --no-deps -T \
  -v "$PWD/repo/packages/db/drizzle:/migrations:ro" --entrypoint node \
  server --no-warnings --input-type=module - <migrate.mjs >>"$log" 2>&1 ||
  fail "a migration failed"

say "Starting"
"${compose[@]}" up -d --no-build --remove-orphans --wait --wait-timeout 120 >>"$log" 2>&1 ||
  fail "the new version is not healthy" restart
sleep 8
[[ $(docker inspect -f '{{.State.Status}} {{.RestartCount}}' \
  "$("${compose[@]}" ps -aq worker)") == "running 0" ]] ||
  fail "the worker does not stay up" restart

echo "$sha" >.deployed
# Only images that this script replaced, and only if nothing uses them.
for id in "${old[@]}"; do docker image rm "$id" >>"$log" 2>&1 || true; done
find logs -name '*.log' -mtime +60 -delete
say "Deployed ${sha:0:7}"
