# API server and web app. The build context is the root of the repository.
FROM node:24-slim AS build
WORKDIR /repo
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1 CI=true
RUN corepack enable
COPY . .

FROM build AS server-build
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@matka/server..."
RUN pnpm --filter "@matka/server..." build
RUN pnpm --filter @matka/server deploy --legacy --prod --ignore-scripts /out \
  && cp -r apps/server/dist /out/

FROM node:24-slim AS server
ENV NODE_ENV=production
WORKDIR /app
COPY --from=server-build /out .
USER node
CMD ["node", "dist/main.js"]

FROM build AS web-build
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@matka/web..."
RUN pnpm --filter "@matka/web^..." build
# Next.js writes these two public values into the browser code at build time.
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
ARG NEXT_PUBLIC_MATKA_API_URL=
ENV NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY \
    NEXT_PUBLIC_MATKA_API_URL=$NEXT_PUBLIC_MATKA_API_URL
RUN pnpm --filter @matka/web build
RUN pnpm --filter @matka/web deploy --legacy --prod --ignore-scripts /out \
  && rm -rf /out/.next apps/web/.next/cache && cp -r apps/web/.next /out/.next

FROM node:24-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=web-build --chown=node:node /out .
USER node
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
