# syntax=docker/dockerfile:1.7
#
# Single production image: Express serves the API and the built React client.
# The same image runs locally (docker compose) and on AWS Lambda. On Lambda, the AWS Lambda
# Web Adapter extension translates Lambda invocations into plain HTTP requests to port 8080;
# outside Lambda the extension is inert and the container is just a normal HTTP server.
#
# Always build for linux/arm64 (Lambda runs Graviton, which is ~20% cheaper than x86):
#   docker build --platform linux/arm64 -t dinnerparty .
# Native npm dependencies (esbuild/rollup binaries used by the client build) are resolved
# inside the Linux build stage, never copied from the host's node_modules.

# Base images are pinned by digest so builds are reproducible and can't silently change
# underneath us; bump deliberately (docker buildx imagetools inspect <image>).
ARG NODE_IMAGE=public.ecr.aws/docker/library/node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
# Distroless runtime: just the node binary + libc. No shell, no package manager, runs as
# non-root — far smaller attack surface (and image) than a full Debian base.
ARG RUNTIME_IMAGE=gcr.io/distroless/nodejs24-debian13:nonroot@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6
ARG LWA_IMAGE=public.ecr.aws/awsguru/aws-lambda-adapter:1.0.0@sha256:b4da35991627bdac98a81c377d0cc28e6989687359576dfda9f0b64be835d648

# ---- build: install all deps, compile server + client ----
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY client client
COPY server server
RUN npm run build -w client && npm run build -w dinnerparty-server

FROM ${LWA_IMAGE} AS lwa

# ---- runtime ----
# The server is bundled by esbuild into dist/ (dependencies included, tree-shaken), so the
# runtime image needs no node_modules and no package manager.
FROM ${RUNTIME_IMAGE} AS runtime
COPY --from=lwa /lambda-adapter /opt/extensions/lambda-adapter
ENV NODE_ENV=production \
    PORT=8080 \
    STATIC_DIR=/app/public \
    AWS_LWA_PORT=8080 \
    AWS_LWA_READINESS_CHECK_PATH=/api/health \
    AWS_LWA_READINESS_CHECK_HEALTHY_STATUS=200
WORKDIR /app
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/client/dist ./public
EXPOSE 8080
# Distroless node images use `node` as the entrypoint.
CMD ["--enable-source-maps", "dist/index.js"]
