Run the website, the API and the database yourself. The command line then talks to your server only.

## What you need

- A computer with Docker that stays on.
- PostgreSQL. Use a direct address, because poolers do not deliver live updates.
- A [Clerk](https://clerk.com) application for sign-in.
- Two HTTPS addresses, one for the website and one for the API. A Cloudflare tunnel works.

## Start it

```prompt
Help me run my own Matka server with Docker.

1. Clone https://github.com/learner-enthusiast/Matka and read the files in its `deploy` folder, and docs/device-authentication.md.
2. Check that Docker and Docker Compose work here, and that ports 3000 and 4000 are free.
3. Set up the folder as the page https://matka.arnabsamanta.in/docs/self-hosting.md shows, with `.env.prod` in mode 600. Explain each value and where I get it. Let me fill in the secrets myself, and never print them.
4. When I say that it is ready, build the images, run the migrations, start the services and check http://127.0.0.1:4000/health.

Do not open any port to the internet. Ask me how I want to put HTTPS in front.
```

```sh
mkdir matka && cd matka
git clone https://github.com/learner-enthusiast/Matka repo
cp repo/deploy/compose.yaml repo/deploy/Dockerfile repo/deploy/migrate.mjs .
cp repo/deploy/.env.example .env.prod && chmod 600 .env.prod
nano .env.prod  # fill in every value
docker compose --env-file .env.prod build
docker compose --env-file .env.prod run --rm --no-deps -T -v "$PWD/repo/packages/db/drizzle:/migrations:ro" --entrypoint node server --no-warnings --input-type=module - < migrate.mjs  # updates the database
docker compose --env-file .env.prod up -d
curl http://127.0.0.1:4000/health
```

The website is then on port 3000 and the API on port 4000, both reachable from that computer only. `repo/deploy/deploy.sh` is the script that updates this website.

## Point the command line at it

```sh
MATKA_SERVER_URL=https://matka-api.example.com matka-cli login
```

Matka remembers the address for this machine.

## Connected agents

An agent such as Claude Code can also follow your sessions through MCP, and answer if you allow it. This is off unless the server sets `MATKA_MCP_URL` and Clerk has the scopes it needs. [Connected agents](https://github.com/learner-enthusiast/Matka/blob/main/docs/mcp/README.md) has the steps.
