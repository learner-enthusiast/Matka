# From the root of the repository: docker build -f apps/worker/Dockerfile -t matka-worker .
FROM node:24-slim AS build
WORKDIR /repo
# Packages are kept between builds, outside of the image.
ENV npm_config_store_dir=/pnpm-store COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY . .
RUN --mount=type=cache,id=matka-pnpm,target=/pnpm-store \
  pnpm install --frozen-lockfile --ignore-scripts --filter "@matka/worker..."
RUN pnpm --filter "@matka/worker..." build
# Copies exactly the versions of the lockfile. pnpm does that only if the
# lockfile says that packages of this repository are copied too.
RUN --mount=type=cache,id=matka-pnpm,target=/pnpm-store \
  sed -i 's/^settings:$/&\n  injectWorkspacePackages: true/' pnpm-lock.yaml \
  && pnpm --filter @matka/worker deploy --prod --ignore-scripts \
    --config.inject-workspace-packages=true /out \
  && cp -r apps/worker/dist /out/

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
USER node
# Without a shell in between, so SIGTERM reaches the worker.
CMD ["node", "dist/main.js"]
