# Backend endpoint
How the app finds Church Hub's backend (churchhub-backend) and its one public host, and how to move new versions to another backend while released versions stay where they are.
Open it to switch release builds to the hub, roll that back, add a feature that calls the backend or hands out a link, or add a top-level path on the hub. What it said before: `docs/backend-endpoint-history.md`.

## One host
Everything of the current version is on `https://hub.radiocrestin.ro` (`HUB_URL`, `app/apps/server/src/service/backend/hubUrl.ts`), behind Cloudflare:

| Path | Served by | What |
|---|---|---|
| `/`, `/en/`, `/landing/*`, `/og/*`, `/robots.txt`, `/sitemap.xml` | the landing page (`app/apps/landing`) | Church Hub's site |
| `/api/*` | the backend, which strips `/api` itself (`createHubFetch`) | every backend route: `/api/health`, `/api/auth/{youtube,drive}[/callback\|/refresh]`, `/api/sync/…` (with `/api/sync/owner/callback`, Google's answer, and `/api/sync/public/churches/:slug`), `/api/accounts/callback/apple` (better-auth's Apple callback), `/api/backup/…`, `/api/signal/…` (HTTP polling), `/api/listen/<room>` |
| `/cdn/*` | the backend (`GET /cdn/<key>`, `src/routes/cdn.ts`) | the bucket's public objects (`churches/`, `libraries/`), read anonymously, and the app's releases (`releases/`, read with the hub's key: [release-downloads.md](release-downloads.md)), cached by Cloudflare |
| everything else | the web app | `/join`, `/song/<id>`, `/screen/<id>`, `/login` (Google's return address, no page), `/admin`, `/<church-slug>` (its page; `/<church-slug>/<app page>` is that church's app for its users, a sign-in for anyone signed out, "no access" for anyone else; and its `/<church-slug>/join`, `/<church-slug>/screen/<id>` short links), `/live/<id>` and `/embed/<id>` (a livestream's video, and its player for other websites), `/videos#t=…` (a church's secret page of all its videos), `/assets/*`, the service worker |

A church's slug always has a hyphen and the platform's own paths are single words, listed in `RESERVED_SLUGS` (`churchhub-backend/src/churchProfile/reservedSlugs.ts`): a new top-level path goes there too. The admin panel is at `https://hub.radiocrestin.ro/api/admin` (`ADMIN_PUBLIC_BASE` is the hub's `/api` base; its Google answer comes back to `/api/sync/owner/callback`, as every sign-in's), its cookies scoped to `/api/admin`, and on its own cluster-internal listener; no other base serves it, the legacy host included (churchhub-backend README, “Admin panel”). The web app's service worker leaves `/api`, `/cdn` and the landing's pages to the network (`publicAppBuild.ts`). Hostnames, ingress and Cloudflare rules live in the private infrastructure repository.

## One base URL
`getBackendBaseUrl()` (`app/apps/server/src/service/backend/`) is the only place the server reads the backend's address. It is, in order:
1. `CHURCH_HUB_BACKEND_URL`, set on one machine: development, tests, a self-hosted backend.
2. `CHURCH_HUB_BUILD_BACKEND_URL`, baked into release builds by `bun build --env=CHURCH_HUB_BUILD_*` (`scripts/compile.ts`). `build-desktop.yml` sets it from the repository variable `BACKEND_PUBLIC_URL`.
3. The hub's backend, `https://hub.radiocrestin.ro/api` (`DEFAULT_BACKEND_URL`), when neither is set: development servers and review builds use it too. The legacy backend, `https://churchub-backend.radiocrestin.ro` (the Cloudflare Worker), is only what released versions up to the switch call.

The base may carry a path prefix, so a route's address is `backendUrl(path, base)` or `` `${base}${path}` ``, never `new URL(path, base)`, which drops the `/api`.

Every caller goes through it:
- Feedback (`service/feedback/relayFeedback.ts`): the sidebar's Feedback button, `POST /feedback`.
- Google sign-in: YouTube (`createYouTubeAuthUrl`, `GET /api/livestream/youtube/auth-url`, token refresh in `youtube/client.ts`), Drive backup (`backup/oauth`, `getDriveService.ts`), the cloud owner (`ownerSignIn.ts`, through the sync service URL).
- Cloud sync (`getSyncServiceUrl`, `CHURCH_HUB_SYNC_URL` narrows it for tests).
- The signaling relay for remote access and live translation (`getSignalingBaseUrl`, `CHURCH_HUB_SIGNALING_URL` narrows it for tests), the pairing code's `&relay=` and the listener link. Every peer also asks its relay which ICE servers to connect with (`GET /signal/:room/ice-servers`, churchhub-backend README "ICE servers"), so a TURN server is set on the backend alone.
- Shared screens (`service/shared-screens`): their relay is the signaling relay's backend (`/shared-screens/*`, Node runtime only), named in each link's `r=`; on the legacy Worker it answers 503 and only viewers near the PC (WebRTC) watch.
- Church Hub Cloud backup (`backup/cloud`): offered only once the backend is not the legacy one (`isCloudBackupAvailable`). The Church Hub Cloud sign-in (the cloud owner's) signs in to it too when the sync service is that backend (`canLinkCloudBackup`, `backupChallenge` on `/sync/owner/sign-in`); its own sign-in remains for a church whose cloud sync lives on another backend.

Links other devices open start with `getPublicAppUrl()` (`CHURCH_HUB_PUBLIC_APP_URL`, default the hub's root): join links (`buildJoinUrl`: `/<slug>/join#t=…`, `s=` only for a service other than the hub's), song links (`songLinkUrl`), screen links (`/<slug>/screen/<id>#g=…`, the same `s=` rule), church pages (`churchPageUrl`). The listener link is the relay's (`listenerLink`, `${relay}/listen/<room>`). Read URLs of a church's library come from the backend (`S3_PUBLIC_URL`, the hub's `/cdn` on the hub's deployment).

A link in a new form that only new web apps and backends read is made only once the backend it names says it reads it: development and review builds hand out links to the production hub too, which runs `main` as last deployed. A shared screen's link is short (`/<slug>/watch#c=v2…`, `r=` only for a relay other than the hub's) only when its relay counts viewers of the short channel (`relayTakesShortChannel`); else it stays long (`#c=v1…&r=…&p=…`), which every web app opens, and keeps its form. For such a change, deploy the web app before the backend: the backend's answer is the switch.

The desktop client never names the backend: it asks the server (the YouTube sign-in URL, the listener link). The public web app keeps the legacy backend as the default for long join links (`/join#c=…`) without `s=`: released versions leave `s` out for it, so it must not change. A short link (`/<slug>/join#t=…`, `/<slug>/screen/<id>#g=…`) without `s=` means the hub's backend (`CURRENT_BACKEND_URL`).

## When the backend is down
The church never waits on the backend: it can be down, hang or answer 5xx at any moment, and everything but sync and phones away from the church works as before. A feature that calls it follows the same rules:
- **A deadline on every call** (`AbortSignal.timeout`): reads 15 s, writes 60 s, relay calls 10 s. Nothing at start-up and no page request waits on the backend; a sign-in first asks `GET /api/backend/check` (3 s).
- **Background work retries with backoff** (`retryDelay`): sync cycles 15 s doubling to 5 min, relay polls up to 30 s.
- **An outage is reported, not thrown:** `isServiceUnreachable(error)` tells it from a refusal; `markUnreachable` / `markReachable` (`service/backend/reachability.ts`) log it once at warning level, then every 10 min, and feed `GET /api/backend/status` and the `backend_status` WebSocket event behind the sidebar's "Changes not synced" row.
- **Phones on the church Wi-Fi use the computer's own address**, never the relay; the relay room re-registers as soon as the relay answers again.
- `e2e/backend-down.spec.ts` takes the backend down, makes it hang and fail (`helpers/backend-switch.ts`); a new call to the backend belongs in it.

## One backend on several hosts
The Node backend answers on every base in `PUBLIC_BASE_URL` (the one new links name: `https://hub.radiocrestin.ro/api`) and `PUBLIC_BASE_URL_ALIASES` (`https://church-hub-api.radiocrestin.ro`). A request gets its links (the listener page's relay) and its Google callbacks on the base it came through (`bindingsForBase`): YouTube and Drive keep their sign-in state in a cookie of the host they started on, so a sign-in begun on the old host must come back to it. Owner and backup sign-ins carry their state in the OAuth `state`, but follow the same rule. Signaling rooms are the same on both hosts (one process, or one Redis).

| Host | Who calls it | Works after the hub |
|---|---|---|
| `churchub-backend.radiocrestin.ro` (the Worker) | released versions; join links without `s=` | unchanged, nothing deployed there |
| `church-hub-api.radiocrestin.ro` | development and review builds made before the hub; churches that joined cloud sync through it (their stored `serviceUrl`) | yes: the same backend, as an alias, links and callbacks on that host |
| `hub.radiocrestin.ro/api` | current versions | yes |
| bucket's own public URL | read URLs handed out before `S3_PUBLIC_URL` moved to `/cdn` (stored by PCs and phones) | yes: the bucket stays public-read on `churches/` and `libraries/` |
| `church-hub.radiocrestin.ro` | join, song and screen links made before; web apps installed there | yes: it keeps serving the web app (no redirect: an installed web app's data lives on its origin) |
| `church-hub.pages.dev` | join links made by v0.1.107, a version no church is offered | no: the address isn't ours, another church's website answers there and `/join` is a 404. Never make a link to it |

## Switching new versions to the hub
1. Deploy a backend image with `createHubFetch` (this change), with `PUBLIC_BASE_URL=https://hub.radiocrestin.ro/api`, `PUBLIC_BASE_URL_ALIASES=https://church-hub-api.radiocrestin.ro`, `S3_PUBLIC_URL=https://hub.radiocrestin.ro/cdn`, `https://hub.radiocrestin.ro` added to `ALLOWED_ORIGINS`, and the four callbacks (`YOUTUBE_`, `DRIVE_`, `OWNER_`, `BACKUP_REDIRECT_URI`) on the hub's `/api`. The host's routing and caching are in the private infrastructure repository.
2. On the Google OAuth client, add these authorized redirect URIs, keeping every older one (the Worker's and `church-hub-api`'s):
   - `https://hub.radiocrestin.ro/api/auth/youtube/callback`
   - `https://hub.radiocrestin.ro/api/auth/drive/callback`
   - `https://hub.radiocrestin.ro/api/sync/owner/callback`
   - `https://hub.radiocrestin.ro/api/backup/callback`
3. Check `https://hub.radiocrestin.ro/api/health/ready` and `https://church-hub-api.radiocrestin.ro/health/ready` both answer, and a YouTube sign-in from a development build completes.
4. Set the variable: `gh variable set BACKEND_PUBLIC_URL --body https://hub.radiocrestin.ro/api`.
5. Cut a release. Its sidecar has the hub's backend baked in; in the installed app, YouTube sign-in opens on the hub.

To roll back, `gh variable set BACKEND_PUBLIC_URL --body https://churchub-backend.radiocrestin.ro` and release again: builds bake the legacy backend.

## What stays on the legacy backend
- Every released version, for everything: the Worker gets no breaking changes.
- A church already connected to cloud sync keeps the service it joined (its stored `serviceUrl`), on any version.
- A join link without `s=`.

## Phones and listeners across versions
After the switch, an updated computer opens its rooms on the new relay and also on the legacy one (`getSignalingRelayUrls`), so phones paired and listener links shared before the switch keep reaching it. Its pairing code and listener link name the new relay. A backend set on the machine (`CHURCH_HUB_BACKEND_URL` or `CHURCH_HUB_SIGNALING_URL`) is the only relay used.

Every phone app with remote access (v0.1.102 on) reads the relay from the pairing code, and a listener page talks to the host it was opened from, so both follow whichever relay the computer named.

| Computer | Phone or listener | Meets on | Works |
|---|---|---|---|
| released | released | legacy relay | yes |
| released | updated | legacy relay (from the computer's code or link) | yes |
| updated, before the switch | either | legacy relay | yes |
| updated, after the switch | paired or linked before the switch | legacy relay (the computer announces there too) | yes |
| updated, after the switch | paired or linked after the switch, released or updated | new relay (from the code or link) | yes |

Remote access and live translation both open their rooms through `startSignalingRelay`, so both are announced on the two relays. The rooms are hosted rooms (`h1` ids, #283): the computer proves itself with its host key on each relay, and the Worker accepts them as well as released versions' rooms. Phone pairings and listener links made by a version before #283 already stopped when the computer updated to it (it serves only its hosted rooms), whichever relay they name.

Delete the legacy announcing (`getSignalingRelayUrls`) once no paired phone or shared link names the legacy relay any more.
