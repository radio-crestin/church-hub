# churchhub-backend on Node (src/node/server.ts), as a container. Build from
# the repository root: the backend imports app/packages/song-formats and the
# texts its pages and emails show from the client's locales.
#   docker buildx build --platform linux/amd64 -f churchhub-backend/Dockerfile -t <image> .
# Dockerfile.dockerignore keeps the context to what this build reads.
# The runtime stage only copies files (no RUN), so an arm64 host builds the
# amd64 image without emulation; the bundle is plain JavaScript.

# Bundle the server, and the process that copies the releases, into one ESM file each, on the build machine's own platform.
FROM --platform=$BUILDPLATFORM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /src/churchhub-backend
COPY churchhub-backend/package.json churchhub-backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY churchhub-backend/tsconfig.json churchhub-backend/tsconfig.node.json ./
COPY churchhub-backend/src ./src
# The song library format the curated library is built with, and the texts
# the backend's pages and emails read from the client's locales (tsconfig
# paths: @church-hub/locales/*). The whole folder, so a new namespace needs no
# change here.
COPY app/packages/song-formats/src /src/app/packages/song-formats/src
COPY app/apps/client/src/i18n/locales /src/app/apps/client/src/i18n/locales
# The song sources every app offers, for the admins' list of libraries.
COPY app/apps/server/src/service/song-sources/built-in /src/app/apps/server/src/service/song-sources/built-in
RUN npm run build:node

# Distroless Node 24: no shell, no package manager, runs as nonroot (65532).
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe
WORKDIR /app
COPY --from=build /src/churchhub-backend/dist/server.mjs /src/churchhub-backend/dist/releases-worker.mjs ./
USER 65532:65532
ENV NODE_ENV=production PORT=8787 HOST=0.0.0.0
EXPOSE 8787
CMD ["server.mjs"]
