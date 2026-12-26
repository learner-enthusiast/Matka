# From the root of the repository: docker build -f apps/worker/Dockerfile -t matka-worker .
FROM node:24-slim AS build
WORKDIR /repo
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@matka/worker..."
RUN pnpm --filter "@matka/worker..." build
RUN pnpm --filter @matka/worker deploy --legacy --prod --ignore-scripts /out \
  && cp -r apps/worker/dist /out/

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
USER node
# Without a shell in between, so SIGTERM reaches the worker.
CMD ["node", "dist/main.js"]
