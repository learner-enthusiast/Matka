# API server and web app. The build context is the root of the repository.
FROM node:24-slim AS build
WORKDIR /repo
# Packages are kept between builds, outside of the image.
ENV npm_config_store_dir=/pnpm-store COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1 CI=true
RUN corepack enable
COPY . .

FROM build AS server-build
RUN --mount=type=cache,id=matka-pnpm,target=/pnpm-store \
  pnpm install --frozen-lockfile --ignore-scripts --filter "@matka/server..."
RUN pnpm --filter "@matka/server..." build
# Copies exactly the versions of the lockfile. pnpm does that only if the
# lockfile says that packages of this repository are copied too.
RUN --mount=type=cache,id=matka-pnpm,target=/pnpm-store \
  sed -i 's/^settings:$/&\n  injectWorkspacePackages: true/' pnpm-lock.yaml \
  && pnpm --filter @matka/server deploy --prod --ignore-scripts \
    --config.inject-workspace-packages=true /out \
  && cp -r apps/server/dist /out/

FROM node:24-slim AS server
ENV NODE_ENV=production
WORKDIR /app
COPY --from=server-build /out .
USER node
CMD ["node", "dist/main.js"]

FROM build AS web-build
RUN --mount=type=cache,id=matka-pnpm,target=/pnpm-store \
  pnpm install --frozen-lockfile --ignore-scripts --filter "@matka/web..."
RUN pnpm --filter "@matka/web^..." build
# Next.js writes these two public values into the browser code at build time.
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
ARG NEXT_PUBLIC_MATKA_API_URL=
ENV NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY \
    NEXT_PUBLIC_MATKA_API_URL=$NEXT_PUBLIC_MATKA_API_URL
RUN pnpm --filter @matka/web build
RUN --mount=type=cache,id=matka-pnpm,target=/pnpm-store \
  sed -i 's/^settings:$/&\n  injectWorkspacePackages: true/' pnpm-lock.yaml \
  && pnpm --filter @matka/web deploy --prod --ignore-scripts \
    --config.inject-workspace-packages=true /out \
  && rm -rf /out/.next apps/web/.next/cache && cp -r apps/web/.next /out/.next

FROM node:24-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=web-build --chown=node:node /out .
USER node
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
