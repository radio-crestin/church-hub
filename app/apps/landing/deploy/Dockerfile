# The landing page (app/apps/landing, `bun run build`) served by an
# unprivileged, read-only nginx at hub.radiocrestin.ro's `/` and `/en/`.
# Build from the repository root:
#   docker buildx build --platform linux/amd64 -f app/apps/landing/deploy/Dockerfile -t <image> .
# The build output is platform independent; the runtime stage's one RUN (the
# Alpine package upgrade) runs under amd64 emulation on an arm64 host.

FROM --platform=$BUILDPLATFORM oven/bun:1.4.2-alpine@sha256:d888c0ae6c86d7866ff10c5aafdd9077b36aee6455b33dd270fb93c0dd5cef6f AS build
WORKDIR /src/app
COPY app/package.json app/bun.lock app/bunfig.toml app/tsconfig.json ./
# A frozen install needs every workspace bun.lock lists.
COPY app/apps/landing/package.json apps/landing/
COPY app/apps/client/package.json apps/client/
COPY app/apps/server/package.json apps/server/
COPY app/packages packages
RUN bun install --frozen-lockfile --ignore-scripts
# The landing reads the app's texts, logo, design tokens and icons.
COPY app/apps/client/src apps/client/src
COPY app/apps/client/public apps/client/public
COPY app/apps/landing apps/landing
WORKDIR /src/app/apps/landing
# The newest release is baked in from GitHub (GITHUB_TOKEN, optional, raises
# the rate limit); the page asks GitHub again in the browser.
ARG GITHUB_TOKEN=""
RUN GITHUB_TOKEN=$GITHUB_TOKEN bun run build \
  && bun deploy/writeSecurityHeaders.ts /src/security-headers.conf dist/index.html dist/en/index.html

FROM nginxinc/nginx-unprivileged:1.31.7-alpine3.24-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7
# The base image's Alpine packages lag their security fixes: upgrade them.
USER root
RUN apk upgrade --no-cache
COPY app/apps/landing/deploy/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /src/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /src/app/apps/landing/dist /usr/share/nginx/html
USER 101:101
EXPOSE 8080
ENTRYPOINT ["nginx", "-g", "daemon off;"]
