# Deploying Matka

Every push to `main` goes live by itself, in this order. Each step starts only if the one before it worked.

1. **Foundation** (GitHub): code checks, tests, and a rehearsal of the deployment with good and broken versions (`deploy/test.sh`).
2. **Deploy** (GitHub runs `deploy.sh` on the server):
   1. Build everything and apply migrations. The version in use goes on working.
   2. Start the new backend beside it and check its answers.
   3. Start the new website beside it and check its pages and files.
   4. Replace the worker. Its jobs wait in the queue for that moment.
   5. Move visitors over, and check again through the public addresses.
   6. Let requests under way finish, then remove the old version.
3. **Release** (GitHub): the CLI goes to npm and the Android app to the downloads page, if their version is new. The package is installed and tried first, and the app has to open on an emulator.

If anything fails before visitors move, they never notice. If the check after it fails, they go back to the version they had, which still runs.

## How it works

`server` and `web` exist twice, as `blue` and `green`. The proxy (Caddy) owns the ports 3000 and 4000, and picks the copy for every request. `.active` names the one in use, `.deployed` the commit, and `logs/` has the details of each deployment. Scripts of earlier websites stay in `static/` for 30 days, for pages that are still open.

## What a change has to respect

- During a deployment, the old website and the old app and CLI talk to the new backend. Add to the API; do not rename or remove what a released version uses.
- The old backend uses the new tables. Migrations only add. `migrations.sh` refuses others. Remove a column one deployment after the code stopped using it, and write `-- nothing uses this any more` into that migration.

## By hand, on the server

    ./deploy.sh COMMIT            # a commit of main
    ./deploy.sh COMMIT --force    # again, also with a changed .env.prod
    docker compose ps
