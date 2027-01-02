#!/bin/bash
# Runs deploy.sh for real, with small stand-ins for the server, the website and
# the worker, while visitors keep asking. Needs Docker, git and Node.
#   deploy/test.sh          all groups at the same time
#   deploy/test.sh GROUP    one of them
set -euo pipefail
groups=(first normal backend website worker late)
if [[ ! ${1:-} ]]; then
  logs=$(mktemp -d)
  for name in "${groups[@]}"; do
    { "$0" "$name" >"$logs/$name" 2>&1 && touch "$logs/$name.ok" || true; } &
  done
  wait
  code=0
  for name in "${groups[@]}"; do
    [[ -e $logs/$name.ok ]] || code=1
    sed "s/^/$name | /" "$logs/$name"
  done
  rm -rf "$logs"
  exit "$code"
fi
group=$1 base=
for index in "${!groups[@]}"; do
  [[ ${groups[index]} != "$group" ]] || base=$((14000 + index * 10))
done
[[ $base ]] || { echo "No such group"; exit 2; }
source=$(dirname "$(readlink -f "$0")")
export COMPOSE_PROJECT_NAME=matka-deploy-test-$group
export MATKA_API_PORT=$base MATKA_WEB_PORT=$((base + 1)) MATKA_DRAIN_SECONDS=4
# Docker Desktop shares the home folder but not /tmp.
mkdir -p "$HOME/.cache"
work=$(mktemp -d "$HOME/.cache/matka-deploy-test.XXXXXX")
visitors=
finish() {
  code=$?
  [[ ! $visitors ]] || kill "$visitors" 2>/dev/null || true
  if [[ $code != 0 ]]; then tail -n 40 "$work"/home/logs/*.log 2>/dev/null | tail -n 60; fi
  ids=$(docker ps -aq --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME")
  [[ ! $ids ]] || docker rm -f $ids >/dev/null
  docker volume rm "${COMPOSE_PROJECT_NAME}_redis_data" "${COMPOSE_PROJECT_NAME}_proxy_state" >/dev/null 2>&1 || true
  docker network rm "${COMPOSE_PROJECT_NAME}_default" >/dev/null 2>&1 || true
  # By name: the groups build identical images, and an id would remove them all.
  images=$(docker image ls --format '{{.Repository}}:{{.Tag}}' --filter "reference=$COMPOSE_PROJECT_NAME-*")
  [[ ! $images ]] || docker image rm $images >/dev/null 2>&1 || true
  rm -rf "$work"
  exit "$code"
}
trap finish EXIT

# A repository with the real deployment files and the stand-ins.
repo=$work/work
git init -q -b main "$repo"
git -C "$repo" config user.name test
git -C "$repo" config user.email test@localhost
mkdir -p "$repo"/{deploy,apps/worker,packages/db/drizzle}
touch "$repo/packages/db/drizzle/.gitkeep"
cp "$source"/{compose.yaml,Caddyfile,check.mjs,deploy.sh} "$repo/deploy/"
echo 'console.log("migrated")' >"$repo/deploy/migrate.mjs"
cat >"$repo/deploy/Dockerfile" <<'D'
FROM node:24-slim AS server
WORKDIR /app
COPY app.mjs version broken ./
CMD ["node", "app.mjs", "server", "4000"]
FROM node:24-slim AS web
WORKDIR /app
COPY app.mjs version broken ./
RUN mkdir -p .next/static && cp version ".next/static/$(cat version).js"
CMD ["node", "app.mjs", "web", "3000"]
D
cat >"$repo/apps/worker/Dockerfile" <<'D'
FROM node:24-slim
WORKDIR /app
COPY app.mjs version broken ./
CMD ["node", "app.mjs", "worker", "0"]
D
cat >"$repo/app.mjs" <<'D'
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
const [part, port] = process.argv.slice(2);
const [version, broken] = ["version", "broken"].map((name) => readFileSync(name, "utf8").trim());
process.on("SIGTERM", () => process.exit(0));
if (part === "worker") {
  if (broken === "worker") process.exit(1);
  setInterval(() => undefined, 1000);
} else
  createServer((request, response) => {
    const { url, headers } = request;
    const bad = broken === part || (broken === `${part}-later` && headers.host.startsWith("proxy"));
    const send = (status, text) => response.writeHead(status).end(text);
    if (url === "/health") return send(200, JSON.stringify({ status: "ok", version }));
    if (url === "/slow") return void setTimeout(() => send(200, version), 2500);
    if (bad && url !== "/") return send(500, "broken");
    if (url === "/trpc/devices.list" || url === "/mcp") return send(401, "");
    if (url === "/sessions") return send(307, "");
    if (url.startsWith("/_next/")) return send(url === `/_next/static/${version}.js` ? 200 : 404, version);
    send(200, `Matka ${version} <script src="/_next/static/${version}.js"></script>`);
  }).listen(Number(port), "0.0.0.0");
D
commit() { # version, what is broken in it
  echo "$1" >"$repo/version"
  echo "${2:-nothing}" >"$repo/broken"
  git -C "$repo" add -A
  git -C "$repo" commit -qm "$1"
  git -C "$repo" push -q origin main
  git -C "$repo" rev-parse HEAD
}
git init -q --bare -b main "$work/origin.git"
git -C "$repo" remote add origin "$work/origin.git"

cat >"$work/visitors.mjs" <<'D'
// Asks without a pause and counts what a visitor would call an error.
const [api, web] = process.argv.slice(2);
const seen = { asked: 0, failed: 0, slowest: 0, errors: {} };
let stopped = false;
async function visit(url, pause) {
  while (!stopped) {
    const began = Date.now();
    seen.asked++;
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      await answer.text();
      if (!answer.ok) throw new Error(String(answer.status));
    } catch (error) {
      seen.failed++;
      const why = `${url.slice(-6)} ${error.cause?.code ?? error.message}`;
      seen.errors[why] = (seen.errors[why] ?? 0) + 1;
    }
    seen.slowest = Math.max(seen.slowest, Date.now() - began);
    await new Promise((resolve) => setTimeout(resolve, pause));
  }
}
process.on("SIGTERM", () => { stopped = true; });
await Promise.all([visit(`${api}/health`, 20), visit(`${web}/`, 20), visit(`${api}/slow`, 5), visit(`${web}/slow`, 5)]);
console.log(JSON.stringify(seen));
D
api=http://127.0.0.1:$MATKA_API_PORT web=http://127.0.0.1:$MATKA_WEB_PORT
home=$work/home
wrong() { echo "WRONG: $*"; exit 1; }
deploy() { # title, commit, expected exit code, expected version, failures allowed
  echo "== $1"
  node "$work/visitors.mjs" "$api" "$web" >"$work/seen" & visitors=$!
  sleep 1
  local code=0
  "$home/deploy.sh" "$2" || code=$?
  kill "$visitors"; wait "$visitors" || true; visitors=
  echo "   visitors: $(cat "$work/seen")"
  [[ $code == "$3" ]] || wrong "deploy.sh ended with $code"
  [[ $(curl -s "$web/") == "Matka $4 "* ]] || wrong "the website is not $4"
  [[ $(curl -s "$api/health") == *"\"$4\""* ]] || wrong "the backend is not $4"
  local worker
  worker=$(docker ps -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME" --filter label=com.docker.compose.service=worker)
  [[ $(docker exec "$worker" cat version) == "$4" ]] || wrong "the worker is not $4"
  [[ $(docker ps -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME" | wc -l) == 5 ]] ||
    wrong "other containers than proxy, server, web, worker and redis run"
  [[ $5 == some || $(node -p "JSON.parse(require('fs').readFileSync('$work/seen')).failed") == 0 ]] ||
    wrong "visitors saw errors"
}

mkdir "$home"
cp "$source/deploy.sh" "$home/"
printf 'DATABASE_URL=none\nREDIS_URL=none\nREDIS_PASSWORD=test\n' >"$home/.env.prod"
first=$(commit v1)
git clone -q "$work/origin.git" "$home/repo"

[[ $group == first ]] || "$home/deploy.sh" "$first"
case $group in
first)
  # As it was: one container each, which hold the ports themselves.
  for part in server:4000:$MATKA_API_PORT web:3000:$MATKA_WEB_PORT; do
    IFS=: read -r name inside outside <<<"$part"
    docker build -q -t "$COMPOSE_PROJECT_NAME-$name:local" --target "$name" -f "$repo/deploy/Dockerfile" "$repo" >/dev/null
    docker run -d --name "$COMPOSE_PROJECT_NAME-$name-1" -p "127.0.0.1:$outside:$inside" \
      --label "com.docker.compose.project=$COMPOSE_PROJECT_NAME" --label "com.docker.compose.service=$name" \
      "$COMPOSE_PROJECT_NAME-$name:local" >/dev/null
  done
  deploy "The first time, from single containers" "$(commit v2)" 0 v2 some
  ;;
normal)
  deploy "A normal deployment" "$(commit v2)" 0 v2 none
  [[ $(curl -s "$web/_next/static/v1.js") == v1 ]] || wrong "an open page lost its files"
  deploy "And back to the other copy" "$(commit v3)" 0 v3 none
  ;;
backend) deploy "A backend that does not work" "$(commit v2 server)" 1 v1 none ;;
website) deploy "A website that does not work" "$(commit v2 web)" 1 v1 none ;;
worker) deploy "A worker that does not stay up" "$(commit v2 worker)" 1 v1 none ;;
late)
  deploy "A website that breaks only after the move" "$(commit v2 web-later)" 1 v1 none
  deploy "A repaired version" "$(commit v3)" 0 v3 none
  ;;
esac
echo "Everything as expected"
