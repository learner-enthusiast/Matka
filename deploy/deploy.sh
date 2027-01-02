#!/bin/bash
# Deploys one commit of main without an interruption. Lives beside compose.yaml
# and .env.prod on the server, with the clone in ./repo.
#   deploy.sh COMMIT [--force]    --force also applies a changed .env.prod
#
# The new backend starts beside the one in use and is checked, then the new
# website. Visitors move over only when both work, and are checked on again
# through the public address. Any failure leaves or puts them back on the
# version that they had.
#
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
mkdir -p logs proxy static
log=logs/$(date +%Y%m%d-%H%M%S)-${sha:0:7}.log
export COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-matka}
project=$COMPOSE_PROJECT_NAME
compose=(docker compose --env-file .env.prod)
files=(compose.yaml Dockerfile Caddyfile migrate.mjs check.mjs)
drain=${MATKA_DRAIN_SECONDS:-20}
say() { echo "$*" | tee -a "$log"; }
setting() { sed -n "s/^$1=//p" .env.prod | tail -1 | tr -d "\"'\r"; }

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

old=$(cat .active 2>/dev/null || true)
[[ $old == blue ]] && new=green || new=blue
# The containers from before there were two copies. They hold the ports.
legacy=()
if [[ ! $old ]]; then
  for service in server web; do
    legacy+=($(docker ps -q --filter "label=com.docker.compose.project=$project" \
      --filter "label=com.docker.compose.service=$service"))
  done
fi

say "Deploying ${sha:0:7} as $new"
before=$(git -C repo rev-parse HEAD)
rm -rf .previous && mkdir .previous
for file in "${files[@]}"; do [[ ! -f $file ]] || cp -p "$file" .previous/; done
image_of() { docker image inspect -f '{{.Id}}' "$project-$1" 2>/dev/null || true; }
replaced=("$(image_of "server:$new")" "$(image_of "web:$new")" "$(image_of worker:local)")
[[ ! ${replaced[2]} ]] || docker image tag "${replaced[2]}" "$project-worker:previous"

switched= worker_replaced= changed=
point_to() { # color: which copy the proxy uses from the next request on
  local change="touch /state/green"
  [[ $1 == green ]] || change="rm -f /state/green"
  "${compose[@]}" exec -T proxy sh -c "$change" </dev/null >>"$log" 2>&1
}
running() { [[ $(docker inspect -f '{{.State.Status}} {{.RestartCount}}' "$1") == "running 0" ]]; }
worker() { "${compose[@]}" up -d --no-build --no-deps --force-recreate worker >>"$log" 2>&1; }
fail() {
  trap - ERR
  say "FAILED: $1. Details: $log on the server"
  "${compose[@]}" logs --no-color --tail 60 "server-$new" "web-$new" worker >>"$log" 2>&1 || true
  git -C repo checkout -q -B main "$before"
  if [[ $switched ]]; then
    if [[ $old ]]; then
      point_to "$old" && say "Visitors are back on the previous version" ||
        say "Visitors could NOT be moved back"
      sleep "$drain"
    else
      "${compose[@]}" rm -sf proxy >>"$log" 2>&1 || true
      docker start "${legacy[@]}" >>"$log" 2>&1 &&
        say "The previous version is running again" ||
        say "The previous version did NOT start again"
    fi
  else
    say "Visitors never left the previous version"
  fi
  "${compose[@]}" rm -sf "server-$new" "web-$new" >>"$log" 2>&1 || true
  cp -p .previous/* . 2>/dev/null || true
  if [[ $worker_replaced && ${replaced[2]} ]]; then
    docker image tag "$project-worker:previous" "$project-worker:local"
    worker || say "The previous worker did NOT start again"
  fi
  exit 1
}
# Nothing may end this script halfway without cleaning up.
trap 'fail "line $LINENO"' ERR

git -C repo checkout -q -B main "$sha"
for file in "${files[@]}"; do cp "repo/deploy/$file" "$file"; done
"${compose[@]}" config -q >>"$log" 2>&1 || fail "invalid settings"

# One at a time: together they could use up the memory of a small server.
for service in "server-$new" "web-$new" worker; do
  say "Building ${service%-*}"
  "${compose[@]}" --progress plain build "$service" >>"$log" 2>&1 ||
    fail "${service%-*} did not build"
done

# The version in use goes on working with the new tables, so a migration only
# adds. What nobody uses any more is removed by a later deployment.
say "Applying migrations"
"${compose[@]}" up -d --wait --wait-timeout 60 redis >>"$log" 2>&1 || fail "the queue does not run"
"${compose[@]}" run --rm --no-deps -T \
  -v "$PWD/repo/packages/db/drizzle:/migrations:ro" --entrypoint node \
  "server-$new" --no-warnings --input-type=module - <migrate.mjs >>"$log" 2>&1 ||
  fail "a migration failed"

check() { # part, address, copy that has to answer
  "${compose[@]}" exec -T "server-$new" node --input-type=module - "$@" \
    <check.mjs >>"$log" 2>&1
}
start() {
  "${compose[@]}" up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 "$1" >>"$log" 2>&1
}

say "Starting the new backend beside the one in use"
start "server-$new" || fail "the new backend is not healthy"
check api "http://server-$new:4000" || fail "the new backend does not answer as it should"
say "Starting the new website beside the one in use"
start "web-$new" || fail "the new website is not healthy"
check web "http://web-$new:3000" || fail "the new website does not answer as it should"

# Files of every website so far, for pages that are still open.
web_id=$("${compose[@]}" ps -q "web-$new")
docker cp -q "$web_id:/app/.next/static/." static/_next-static.tmp >>"$log" 2>&1 || fail "the website's files cannot be read"
mkdir -p static/_next/static
cp -r static/_next-static.tmp/. static/_next/static/
rm -rf static/_next-static.tmp
chmod -R a+rX static

# Jobs wait in the queue for the moment that this takes.
say "Replacing the worker"
worker_replaced=1
worker || fail "the new worker did not start"
sleep 8
running "$("${compose[@]}" ps -aq worker)" || fail "the new worker does not stay up"

say "Both work. Moving visitors over"
switched=1
if ! cmp -s Caddyfile proxy/Caddyfile; then
  cp Caddyfile proxy/Caddyfile
  chmod -R a+rX proxy
  changed=1
fi
if [[ ! $old ]]; then
  # Only this first time the ports change hands, which takes some seconds.
  "${compose[@]}" pull -q proxy >>"$log" 2>&1 || fail "the proxy cannot be downloaded"
  [[ ${#legacy[@]} == 0 ]] || docker stop "${legacy[@]}" >>"$log" 2>&1
  changed=
fi
# Starts it only if it does not run or its settings in compose.yaml changed.
"${compose[@]}" up -d --no-deps proxy >>"$log" 2>&1 || fail "the proxy does not run"
if [[ $changed ]]; then
  # Directly, because a container may see a replaced file late.
  "${compose[@]}" exec -T proxy caddy reload --adapter caddyfile --config - \
    <Caddyfile >>"$log" 2>&1 || fail "the proxy does not accept its settings"
fi
point_to "$new" || fail "the proxy did not take the new address"
check api "http://proxy:4000" "$new" || fail "the backend does not answer through the proxy"
check web "http://proxy:3000" "$new" || fail "the website does not answer through the proxy"
api_url=$(setting NEXT_PUBLIC_MATKA_API_URL)
web_url=$(setting MATKA_WEB_ORIGIN)
if [[ $api_url == https://* && $web_url == https://* ]]; then
  say "Checking the public addresses"
  check api "$api_url" "$new" || fail "the backend does not answer at its public address"
  check web "${web_url%%,*}" "$new" || fail "the website does not answer at its public address"
fi

trap - ERR
echo "$new" >.active
echo "$sha" >.deployed
# Requests under way end first. Live connections then come over by themselves.
sleep "$drain"
if [[ $old ]]; then
  "${compose[@]}" rm -sf "server-$old" "web-$old" >>"$log" 2>&1 || say "The previous version still runs beside the new one"
elif [[ ${#legacy[@]} != 0 ]]; then
  docker rm "${legacy[@]}" >>"$log" 2>&1 || true
fi
# Only images that this script replaced, and only if nothing uses them.
for id in "${replaced[@]}"; do [[ ! $id ]] || docker image rm "$id" >>"$log" 2>&1 || true; done
find logs -name '*.log' -mtime +60 -delete
find static -type f -mtime +30 -delete
# From the next time on. This run has already read its own copy.
if ! cmp -s repo/deploy/deploy.sh deploy.sh; then
  install -m 755 repo/deploy/deploy.sh .deploy.sh.next && mv .deploy.sh.next deploy.sh
fi
say "Deployed ${sha:0:7}"
