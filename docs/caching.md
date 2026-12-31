# Caching
What each layer of Church Hub keeps, for how long, and what refreshes it: the CDN, the backend, the web app, the desktop server and the client's queries.
Open it before you add a route, a public object, a client file or a query whose data changes elsewhere; the hub's path layout is in `docs/backend-endpoint.md`.

## Rules
- Anything someone's own (a church's private data, a token's answers) is `no-store`. Anything revocable is cached only briefly, or under a name that changes when it does.
- Content named by its content (hashed client files, a church's segments, snapshots and media, library shards) is `immutable`.
- Everything else is revalidated: `no-cache` plus an ETag, answered with a 304 while unchanged.

## Cloudflare (free plan), in front of hub.radiocrestin.ro
The cache rules (in the private infrastructure repository) make `/assets/`, `/landing/`, `/og/` and `/cdn/` cacheable and bypass `/api/`. The edge follows the origin's `Cache-Control` (`s-maxage` first) and never stores errors. HTML is not cached at the edge.

## Backend (Node runtime)
| Route | Cache-Control | Where |
|---|---|---|
| `/cdn/…` segments, snapshots, media, shards | `public, max-age=31536000, s-maxage=86400, immutable` | `src/cdn/cdnCacheControl.ts` |
| `/cdn/…/head.json`, `media/index.json` | `public, max-age=0, s-maxage=5, must-revalidate` | same |
| `/cdn/libraries/` catalog, featured, manifests | `public, max-age=60` | same |
| `/cdn/releases/files/…` (the app's installers, updates, song files, named by their content) | `public, max-age=31536000, immutable` | same |
| `/cdn/releases/` lists, and the fixed addresses' redirects | `public, max-age=0, s-maxage=5, must-revalidate` | same, `src/releases/serveReleases.ts` |
| `/sync/read/…/head.json`, `media/index.json`, `bibles/index.json` (a joined device's own address) | `private, no-cache` | `src/routes/deviceRead.ts` |
| `/sync/read/…` snapshots, segments | `no-store`: cut to the device's rights of now, which the name doesn't say | same |
| `/sync/read/…` media and Bible files | `private, max-age=31536000, immutable` | same |
| `/sync/openapi.json`, `/sync/docs` | `public, max-age=300` | `src/node/defaultCacheControl.ts` |
| a shared song (`/sync/song-links/…`), a church's public page | `public, max-age=60` (their own) | their routes |
| everything else, every error | `no-store` | `defaultCacheControl` |

On top of that, reads (GET, HEAD) carry an ETag and answer 304 while it matches, and answers are gzipped (`createApiApp`; Cloudflare re-encodes to brotli for browsers). `/cdn` passes the bucket's ETag, `Last-Modified` and ranges through. The edge keeps immutable objects at most a day, so a church path that was rotated (a revoked device) or deleted leaves the CDN within a day. The Worker has none of this and stays unchanged.

## Web app (`dist-public`, nginx in `app/apps/client/deploy/`)
- `/assets/*` (hashed): `immutable`, but never on a 404. `sw.js`, the manifest and the pages: `no-cache`. Text, JSON and wasm are gzipped.
- The service worker (`publicAppBuild.ts`) precaches the app shell. It answers a church's `head.json` and media index network-first, and its segments, snapshots and media cache-first. It leaves `/api`, `/cdn` navigations and the landing's pages to the network.
- A church's library lives in the browser's own SQLite on OPFS (the browser server), so the read path never refetches it.

## Desktop server (`app/apps/server/src/utils/static-server.ts`)
- Hashed `/assets/*`: `immutable`. Every other client file: `no-cache` with a weak ETag and a 304.
- A device on the network (a phone, a second computer) gets text files gzipped, made once per file version and kept in memory. The desktop app on the computer itself gets them as they are.
- Background media is `immutable` (`serveMediaFile.ts`, files named by content).

## Client queries (TanStack Query)
- Defaults (`provider/QueryClientProvider.tsx`): no refetch on window focus, a 10-minute `gcTime`.
- The websocket keeps songs and programs fresh (`song_updated`, `songs_changed` for a job's many, `sync_applied`, and `refreshLibraryAfterGap` after it was down). So the song lists are kept a minute (`useSongsInfinite`) and the alphabetical list five.
- The presentation state arrives over the websocket (`setQueryData`).
- The Bible history is kept whole, for years, so a verse shown here is put into the cache (`useBibleHistory`). It is read again a minute later, or when the server's count differs.
- A query whose data changes elsewhere without a websocket event keeps `staleTime: 0`, or names its own.
