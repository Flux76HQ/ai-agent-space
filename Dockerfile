ARG NODE_IMAGE=node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS base
WORKDIR /app
ENV npm_config_maxsockets=4 npm_config_prefer_offline=true
COPY package.json package-lock.json ./
COPY scripts/hooks.mjs scripts/hooks.mjs

FROM base AS build
RUN --mount=type=cache,id=ai-agent-space-npm,target=/root/.npm,sharing=locked \
    npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts VERSION ./
COPY src src
COPY public public
COPY server server
ARG GIT_COMMIT
RUN SPACE_COMMIT="$GIT_COMMIT" npm run build

FROM base AS production
ARG TARGETARCH
RUN --mount=type=cache,id=ai-agent-space-npm,target=/root/.npm,sharing=locked \
    case "$TARGETARCH" in amd64) cpu=x64 ;; arm64) cpu=arm64 ;; *) exit 1 ;; esac \
    && npm ci --omit=dev --no-audit --no-fund --cpu="$cpu" --os=linux --libc=glibc \
    && test -d "node_modules/@node-rs/argon2-linux-$cpu-gnu"

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=production /app/node_modules node_modules
COPY package.json .
COPY --from=build /app/dist dist
COPY server server
COPY src/events.ts src/files.ts src/people.ts ./src/
COPY VERSION .
ARG GIT_COMMIT
ENV SPACE_COMMIT=$GIT_COMMIT
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","server/start.ts"]
