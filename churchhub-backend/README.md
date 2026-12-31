# Google OAuth Worker

A Cloudflare Worker that handles Google OAuth authentication for the ChurchHub
app — both the **YouTube** (livestream) and **Google Drive** (database backup)
flows. Both flows share the SAME Google OAuth client
(`YOUTUBE_CLIENT_ID`/`YOUTUBE_CLIENT_SECRET`); they differ only in scopes and
callback URI, so the app ships with **no embedded Google credentials**.

## Overview

This worker provides a stateless OAuth flow using:
- **PKCE** (Proof Key for Code Exchange) for enhanced security
- **Encrypted cookies** for state management (no database required)
- **AES-256-GCM** encryption for cookie security

## Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth/youtube` | GET | Initiates the YouTube OAuth flow, redirects to Google. `origin` must be in `ALLOWED_ORIGINS`; `mode=redirect` takes a `returnUrl` on that same origin |
| `/auth/youtube/callback` | GET | Handles Google callback, returns tokens (+ channel info) |
| `/auth/youtube/refresh` | POST | Refreshes a YouTube access token |
| `/auth/drive` | GET | Initiates the Drive backup OAuth flow (`drive.appdata` + identity scopes); same `origin`/`returnUrl` rules |
| `/auth/drive/callback` | GET | Handles Google callback, returns tokens (+ account email) |
| `/auth/drive/refresh` | POST | Refreshes a Drive access token |
| `/health` | GET | Health check endpoint |
| `/health/ready` | GET | Readiness: 503 `{status:"starting"}` while the Node runtime's startup sync probe is pending (at most about 2 min: each probe has a 20 s deadline, retried after 2, 10 and 30 s), else 200 with `sync`: `enabled`, `disabled` (every startup probe failed; /sync answers 503 and the probe runs again every 5 min until one passes) or `off`. Always ready on the Worker. Use it for readiness/startup probes and `/health` for liveness |
| `/sync/*` | GET, POST, PUT, DELETE | Cloud sync service (see below); documented at `/sync/openapi.json`, rendered at `/sync/docs` |
| `/backup/*` | GET, POST, DELETE | Church Hub Cloud backup, free with Google sign-in (see below); documented at `/backup/openapi.json`, rendered at `/backup/docs` |
| `/feedback` | POST | What people send with the app's Feedback button: a message, a marked-up picture, or both. Kept privately, read in the admin panel (see [Feedback](#feedback-feedback)) |
| `/shared-screens/*` | GET, PUT, DELETE | Shared screens' relay (see below): Node runtime only, 503 on the Worker |
| `/live/*` | GET, PUT, POST, DELETE | A church's live presentation state, its stream and the WebRTC mesh's signaling and tickets (see below); documented at `/sync/openapi.json`. Node runtime only, 503 on the Worker (but `/live/ticket-key`) |
| `/videos/:id`, `/videos/:id/events`, `/video-page/events` | GET | A church's livestream videos: one by its id, and the secret page of them all, live (see below); documented at `/sync/openapi.json`. The events are Node runtime only, 503 on the Worker |
| `/chat/*` | GET, POST, DELETE | A church's end-to-end encrypted chat log (see below); documented at `/sync/openapi.json`. Node runtime only, 503 on the Worker |
| `/signal/*`, `/listen/:room` | GET, POST | The WebRTC signaling relay for remote access, live translation and screen links, and the listener page (see below) |
| `/cdn/<key>` | GET, HEAD | Node only: the bucket's public objects (`churches/`, `libraries/`), read anonymously, for a CDN to cache: immutable objects a year in the browser and a day at the edge, `head.json` and media indexes 5 s at the edge, library lists a minute; conditional and range requests pass through; private keys are 404 (`src/routes/cdn.ts`). Point `S3_PUBLIC_URL` at `<host>/cdn` to hand out read URLs on it |
| `/cdn/releases/<path>` | GET, HEAD | Church Hub's own hub only: the app's installers, updates, notes and song files, from the copies it keeps of this repository's releases (`src/node/releases/`). Addresses, settings, what is kept: `docs/release-downloads.md` |

> Drive setup: enable the **Google Drive API** in the same Google Cloud project
> and register `https://churchub-backend.radiocrestin.ro/auth/drive/callback`
> as an additional authorized redirect URI on the SAME OAuth client.

## Open rooms (`/signal/:room/check`)

A room is open while it is registered (an hour from the host's last
register) and its host is seen. Register marks it seen (`seen:<room>`, for
`SIGNAL_HOST_SEEN_SECONDS`, default 120), and so do the host's requests for
offers (a held one at least every 30 s, see below; polls every 2 s on the
Worker; a hidden browser tab's, every minute): at most once per
quarter of that time per room and process (a memory map of at most 10,000
rooms), for a registered room only (a released app's room within
`SIGNAL_RATE_LIMITER`, as its other host writes). A PC
switched off without closing its room (the desktop app kills its server on
exit) or off the internet reads closed within two minutes: `check` answers
`active: false` and offers to it get 404, so phones run the church
themselves at once instead of waiting 20 s for an answer. `check` says
nothing else of a room. A room registered before this rule came in counts
as open, as before, until its host registers it again (within 30 minutes).
Opening a new hosted room counts against `SIGNAL_RATE_LIMITER` (anyone can
make a host key); registering a room that is open never does, so a live PC
is never refused.

## Held requests for offers (`/signal/:room/offers?wait=<seconds>`)

On Node the host's request for offers can be held: with `wait` (at most
25 s, and a quarter of `SIGNAL_HOST_SEEN_SECONDS`), an empty answer waits
until a phone leaves an offer in the room or the time is up, so an idle
host asks a couple of times a minute instead of every 2 s, and an offer is
handed over at once. The offer rings a bell (`signal/offerBell.ts`): with
Redis, a `PUBLISH` on the one `signal-offers` channel, which every replica
subscribes to and wakes the requests it holds for that room; without, this
process's memory. A held answer says `held: true` and whether the room is
still `registered` (a restarted relay forgot it: the host opens it again,
no `check` needed); a room that isn't registered is never held. A process
holds at most 10,000 requests, 4 per room; past that, and on the Worker
(no bell), the answer comes at once without `held` and the host polls. A
ring lost while Redis reconnects delays that phone by one held request,
never loses its offer.

## ICE servers (`/signal/:room/ice-servers`)

Every peer asks the relay which ICE servers to connect with before it
connects: the PC for its STUN, and phones, listeners and screen devices for
STUN and the TURN server. So a TURN server can be added, moved or removed
without an app release. A peer whose relay doesn't answer within 1.5 to 3 s,
or is an older one, uses public STUN.

- **STUN** goes to anyone: Google's and Cloudflare's free public servers, or
  `STUN_URLS`.
- **TURN** credentials go only to a hosted room's host (by its key), or to a
  device while the host has the room open. They are short-lived and in
  coturn's REST scheme (`use-auth-secret`): the username is
  `<expiry>:<random id>`, and the password is
  `base64(HMAC-SHA1(TURN_SECRET, username))`. The TURN server checks them
  itself, and `TURN_SECRET` never leaves this service. A released app's room
  gets STUN only.
- **Limits:** the per-address `SIGNAL_RATE_LIMITER`, and `Cache-Control: no-store`.
- **The PC's werift peers use STUN only.** werift supports one TURN server
  without TLS, and an unreachable one throws an unhandled error. The device
  side relaying is enough for the two to connect.

| Name | |
|---|---|
| `STUN_URLS` | Optional: comma-separated STUN URLs replacing the public list |
| `TURN_URLS` | Optional: comma-separated TURN URLs, e.g. `turn:turn.example.org:3478?transport=udp,turn:turn.example.org:3478?transport=tcp,turns:turn.example.org:443?transport=tcp` |
| `TURN_SECRET` | coturn's `static-auth-secret` (secret; `openssl rand -hex 32`). Both TURN settings unset = STUN only |
| `TURN_TTL_SECONDS` | How long credentials last (default 28800, 8 hours: a long service and more) |

Check a deployment end to end with `bun scripts/turnCheck.ts <relay> <host key>`
(from `app/apps/client`). It opens a room, takes the room's ICE servers, and
connects two relay-only peers through the TURN server.

## Cloud sync (`/sync/*`)

The one writer of every church's synced library
(`docs/design/cloud-sync-and-shared-library.md` §3-6). A church server
registers, owned by an account (a verified email) or as a guest (`POST /sync/churches`),
mints device tokens for its users (`POST …/devices`), and every device writes
through `POST …/changes` (roles and users included, T-173): authenticated by
its token, each change authorized against its author's permissions (a phone's
own user, or the user the church server names), version-checked, then published to
an S3-compatible bucket as one segment under `churches/<churchId>-<pathSecret>/`.
The church PC reads that public, unlisted path directly. Every other device
reads at an address of its own, `/sync/read/<churchId>/<deviceId>/<signature>/`
(`src/routes/deviceRead.ts`): the same files, cut to what its user may see at
that moment, gone with the device or the user (`src/sync/read/`). A church
from before these addresses moves to a new path secret on its first call, so
the path its devices once shared opens nothing.
Who may read what, and how each grant is taken back: [docs/cloud-data-access.md](../docs/cloud-data-access.md).

**No database.** Each church's state (its devices, as token hashes only; its
roles, users and permissions; every row's version; the segments after the
snapshot) is one object, `sync-state/<churchId>.bin`, gzipped and sealed
with AES-256-GCM under a key derived from `SYNC_SECRET`. It can sit in the
public bucket (without the secret it is unreadable, and tampering is
detected), or in a private bucket of its own (`S3_STATE_BUCKET`), which is
better still. Every change is a compare-and-swap on that object: the service
writes it with `If-Match` on the ETag it read, and when another write got
there first (412) it reads again and retries.

So the bucket must support **conditional writes** (`If-Match` and
`If-None-Match: *` on `PutObject`): Cloudflare R2, AWS S3, MinIO and Hetzner
Object Storage do. Hetzner matches `If-Match` only against the bare ETag and
refuses the quoted one even when it is current; the service then writes again
with the bare form when the object's ETag is the one it sent
(`src/utils/putIfMatch.ts`), and keeps using it on that bucket. A store
without them can't keep concurrent writers apart, and some honour them only
on unversioned buckets: check a new bucket with
`bun scripts/probeConditionalWrites.ts` (same `S3_*` settings; it writes and
deletes one object under `probe/`, exit 1 = unsafe). The service also
lists its own prefixes (with its keys) to delete what a snapshot replaced:
after each compaction, the snapshot before last and every segment it covers
go, so no lifecycle rule is needed and none can delete a segment `head.json`
still lists. Missing settings make the routes answer `503 not_configured`,
so the rest of the Worker deploys without them.

**Settings** (Worker vars or secrets, or environment when self-hosted):

| Name | |
|---|---|
| `SYNC_SECRET` | Hashes the device tokens and, derived, encrypts the church states (secret; `openssl rand -hex 32`). Losing it locks every church out. |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION` | An S3-compatible bucket with conditional writes, path-style (`S3_REGION` defaults to `auto`, R2's) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Read, write and list keys, held only by the service (secrets) |
| `S3_PUBLIC_URL` | The bucket's public read URL (anonymous `GetObject` on `churches/*`, no listing) |
| `S3_STATE_BUCKET` | Optional: a private bucket (same endpoint and keys) for `sync-state/` |
| `SYNC_COMPACT_AFTER` | Segments between snapshots (default 40) |
| `SYNC_LOWEST_FORMAT` | The lowest sync format taken (default 1: every app version); a write in an older one is answered 426 `update_required` (`docs/sync-format.md`) |
| `LOG_LEVEL` | Optional: `debug` logs each step's time of the web sign-in's slow calls (the church list, opening a church) as `[timing]` lines (`src/utils/debugTimer.ts`) |
| `SYNC_RATE_LIMITER` | Rate-limit binding on registration and on founding a church from the web app (bound in `wrangler.toml`: 3/min per IP; optional when self-hosted) |
| `BETTER_AUTH_SECRET` | Optional, Node only: better-auth's secret, which encrypts its session, state and account cookies (secret; 32+ random bytes, `openssl rand -hex 32`). Unset = one derived from `SYNC_SECRET` for better-auth alone; setting it later signs everyone out once |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | The Google OAuth client sign-ins use (the one YouTube and Drive share); register `<this service>/sync/owner/callback` on it (the address registered before better-auth, handed on to its Google callback) |
| `APPLE_TEAM_ID`, `APPLE_SERVICES_ID`, `APPLE_BUNDLE_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Optional: Sign in with Apple (the key's .p8 as PEM, `\n` escapes read as newlines); register `<this service>/accounts/callback/apple` as the Services ID's return URL and `<this service>/sync/apple/notifications` for its notifications |
| `TELNYX_API_KEY`, `EMAIL_FROM` | Optional: sign-in by a 6-digit code sent by email, through Telnyx's Email API (secret key), from an address on a domain verified in Telnyx. Unset = no email sign-in |
| `EMAIL_DAILY_LIMIT` | Optional: emails a day at most (default 100, at least 3), the last one kept for the alert and a fifth for addresses that own a church or have signed in before (a church's user list is no proof: the church writes it), so a flood of unknown addresses can't lock them out; the alert goes when the rest is used up, and past it a stranger gets the same answer as a code sent, and none goes (the address and the IP still counted as for a code sent), so no answer, nor the next, tells whether an address is known. 20 codes a day per IP, then 10 a day per address, 5 in 15 minutes, a minute apart, counted by HMAC in a sealed ledger kept only for its day (`src/accounts/email/emailLedger.ts`); the day's first code also deletes the codes nobody used. Each code has 5 tries, counted in the bucket before better-auth checks one (`reserveCodeTry.ts`), given back only once better-auth has made a new code, and better-auth limits each IP to 10 codes asked and 30 tried in 10 minutes |
| `ADMIN_ALERT_EMAIL` | Optional: where the one alert a day goes when the limit is reached (kept only in the deployment's environment) |
| `GOOGLE_AUTH_URL`, `GOOGLE_TOKEN_URL`, `GOOGLE_USERINFO_URL`, `APPLE_AUTH_URL`, `APPLE_KEYS_URL`, `APPLE_REVOKE_URL`, `TELNYX_API_URL` | Optional: the providers' endpoints, for a test's stand-in |

**The owner** (§6). `GET /sync/owner/sign-in?returnUrl&nonce[&provider]`
seals the return URL and nonce into a sign-in flow (AES-GCM) and sends the
browser through better-auth (`src/accounts`, Node only) to Google (scopes
`openid email`) or Apple. better-auth runs without a database: its OAuth
state and the session are encrypted cookies, and a session carries its
account's generation, so signing out or deleting the account ends it. It
comes back to `/sync/auth/finish`, which redirects to `returnUrl` (the
church PC's loopback page, or an `ALLOWED_ORIGINS` one) with the PC's nonce
and an owner ticket: `cho_<payload>.<HMAC>`, signed with `SYNC_SECRET`,
valid one hour. With `provider=email` the browser goes to the backend's
own code page (`/sync/auth/email`), which emails a 6-digit code through
Telnyx and signs in with it. One email is one account, whichever way it
signs in: a church's owner is matched by verified email. The owner is kept in the church's state; empty
marker objects `sync-owners/<hmac(email)>/<churchId>` list an account's
churches. With a ticket (`Authorization: Bearer cho_…`) the owner lists
their churches, recovers one on a new PC (`…/recover`: a fresh server
token), revokes every device and rotates the path (`…/reset`), and offers
the church to another account (`…/transfer`), which accepts it
(`…/accept`). A guest church is claimed by its server (`POST …/owner`).

**The web app keeps its sign-in.** Every sign-in (`/sync/owner/sign-in`,
through better-auth) leaves a session in the browser: better-auth's
HttpOnly cookies (`church-hub.session_token` and the encrypted
`church-hub.session_data`, `__Secure-` on https), scoped to the base's
routes (`/api` on the hub), no server-side store; 30 days from the sign-in,
12 hours for a super admin (a Google sign-in on the allowlist), never
extended. Each visit trades it for a fresh member ticket
(`POST /sync/member/session/refresh`, from an `ALLOWED_ORIGINS` page or this
base's own; `401 no_session` once it ended), an hour at most and never past
the session's end, which the page keeps in memory only: `chm_`, or `chma_`
for a super admin. Only the member routes take them: the owner's routes
(`/sync/owner/*`, claiming a church, the curator's) take a fresh sign-in's
`cho_` ticket. `DELETE …/session` signs out everywhere: each account (its
verified email) has a session generation in the private store
(`sync-web-sessions/<hmac(email)>`), every session is stamped with the one
it was made in, every read checks it, and signing out (or deleting the
account) moves it on, which ends the account's sessions in every browser, a
copied cookie too (`src/routes/memberSession.ts`,
`src/accounts/readSignedIn.ts`, `src/sync/members/webSessionGeneration.ts`).

**A church founded on the web app.** Someone signed in on the web app who is
in no church can start one: `POST /sync/member/churches` (an owner ticket;
`{ name, city, country, userName }`, rate-limited by `SYNC_RATE_LIMITER`)
registers it owned by the ticket's account (at most 10 owned churches per
account, `409 too_many_churches`), names it (its public page, as below),
adds the founder as its super admin user with the ticket's email, and
answers that user's device (`201`, like `POST …/churches/:id/devices`) with
the church's `slug`. The browser runs the church on that device and
uploads its library; the server token is never handed out: the church's PC
takes it over later with the owner's `…/recover` (`src/sync/members/foundChurch.ts`).

**One PC per church server.** The church PC names its installation on
every call (`X-Church-Hub-Installation`, `-Name`). A local backup restored
on another PC carries the server token; the service answers that other
installation `409 server_in_use` (who holds it, last seen when) until the
user picks it (`POST …/takeover`).

**On Cloudflare**, once:

```bash
npx wrangler r2 bucket create church-hub-sync # public access through a custom domain; no listing
```

Then add the secrets above to `.prod.vars` (an R2 API token with read and
write on the bucket). Plan on the Workers paid plan: compacting a large
library (building, gzipping and uploading a snapshot of several MB) will
likely take more than the free plan's 10 ms of CPU per request.

**Self-hosted**: the whole backend runs on Node or Bun with your own bucket
(MinIO, AWS S3, R2…); see [Self-hosted (Node)](#self-hosted-node).
Compaction holds a church's whole library in memory while it writes the
snapshot (gzipped as it is written, a row at a time): a 28,000-song library
needs a few hundred MiB, so give the process room for its largest church
(`--max-old-space-size` and the container's limit). A compaction that
fails is logged and tried again on the next write; the write itself is
still answered.

The app points at it with `CHURCH_HUB_SYNC_URL` (or `serviceUrl` in
`POST /api/sync/cloud`). The e2e spec `app/apps/client/e2e/cloud-sync.api.spec.ts`
runs it (`bun src/node/server.ts`) against an S3 stand-in, and
`cloud-owner.spec.ts` with a Google stand-in too.

For the owner sign-in in production, register
`<PUBLIC_BASE_URL>/sync/owner/callback` (and each alias base's) as an
authorized redirect URI on the Google OAuth client: better-auth sends Google
there, and the route hands the answer on to its own callback.

## Shared screens (`/shared-screens/*`)

A church PC shares one of its screens by a link (`<public app>/<slug>/watch#c=<channel>`, plus
`&r=<relay>` when the relay isn't the hub's); everyone holding it watches that screen live in a
browser, drawn from state, never video. A viewer near the church reads the PC's room from the
first snapshot (`room`) and watches the PC directly over WebRTC. The PC makes such a short link
only when this relay takes short channels (`GET …/viewers` of one answers); else, as before
them, a long one (`/watch#c=v1…&r=…&p=<room>`), which every web app opens. Both keep working.
The PC sends one stream; this relay keeps the newest snapshot and fans it out, so the PC's
load doesn't grow with the viewers (`src/routes/sharedScreens.ts`).

- The PC holds the channel's publish key (`Authorization: Bearer`); the channel id is
  `v2` + the first 22 characters of base64url(SHA-256(key)) (128 bits), or `v1` + all 43 for
  links made before. It `PUT`s blobs (a song's slides, the screen's settings, each
  once, under the hash of its text) and snapshots (ids and positions, ~600 bytes a slide
  change), and `DELETE`s the channel to revoke it: viewers hear at once, and it never opens again.
- A viewer holds the channel id alone: `GET …/events` is a server-sent-event stream (the
  newest snapshot first, a comment every 15 s), `GET …/blobs/:hash` is immutable and cached.
  410 `{ reason: revoked | expired }` once the link ended.
- **Across replicas** the snapshots go through Redis Pub/Sub (`REDIS_URL`, `createRedisHub`),
  each replica counting its viewers in a Redis hash; without Redis, one replica only.
- **Behind a proxy** the event streams must not be buffered or cut early: the routes send
  `X-Accel-Buffering: no`; give the ingress a read timeout well over 15 s (e.g.
  `proxy-read-timeout: 3600`).
  A size or buffering limit on a proxy holds a whole answer back until it ends, so a
  stream's page gets nothing at all: exempt each new stream's path there **before its
  release**. Today's four: `/shared-screens/<channel>/events`, `/videos/<id>/events`,
  `/video-page/events` and `/live/churches/<id>/stream` (each under the public base's path,
  `/api` on the hub).
- `SHARED_SCREENS_RATE_LIMIT_PER_MINUTE`: viewer streams per IP and writes per channel
  (default 1200: a whole congregation shares the church's address). 500 viewers per channel at most.

## Live presentation state (`/live/*`)

What a church's presentation shows now, through this service: whoever runs it
(the church PC, or a browser's server while the PC is off) publishes each
change, and every other device follows one stream. Routes in
`src/routes/live.ts`, the rest in `src/live/`; documented in `/sync/openapi.json`.

- **Routes**, under `/live/churches/:churchId`, with the same device tokens as
  /sync: `GET` the snapshot (`control_room.view`); `PUT { id, state, peerId? }`
  the next state (`control_room.control`, answers `{ seq, updatedAt }`);
  `POST`/`DELETE …/lease` (the church server only); `GET …/stream`
  (`control_room.view`): server-sent events, `hello` (the snapshot and this
  connection's `peerId`) first, then `state` for each change in seq order (the
  writer's own too), `lease`, and `: ping` every 15 s. Errors are `{ error, code }`.
  A PUT's `peerId` is kept as the writer's only when it names an open stream of
  the same device.
- **The state** is checked for the shape the app's screens draw from
  (`parseLiveState`: lists are lists, texts texts, numbers numbers; unknown fields
  pass), else 400 `invalid_request`. The app checks what it receives the same way.
- **Order**: each church has a `seq`, +1 per accepted change, kept in memory and
  loaded from the bucket on first use.
- **The PC's lease** lasts 30 s from each `POST` (the PC renews it every 10 s and
  `DELETE`s it on shutdown). While it holds, any other device's `PUT` is 409
  `pc_live` with the lease; the server device always passes. Taking, releasing and
  lapsing are announced on the stream (`lease`), renewals are not. In memory only.
- **Persistence**: the newest `{ seq, id, state, writer, updatedAt }` is sealed
  (AES-256-GCM, a key derived from `SYNC_SECRET` for this purpose alone, the church
  id as associated data) at `live/<churchId>.bin` in the private states bucket.
  At most one write per church is in flight, none within 250 ms of the last one's
  start; changes meanwhile are merged into the next write, which always carries the
  newest state. Writes are conditional on the ETag (`If-None-Match: *` for the
  first); a lost one reads the object again and adopts a newer seq found there.
  On SIGTERM the pending writes are flushed before the exit.
- **Auth without the bucket**: production reads the church state from the bucket
  at 100-400 ms a call, so these routes check tokens against a copy cached for
  15 s (`readCachedChurch`, existing churches only, 1,000 at most), dropped
  whenever this process writes the church. An open stream's caller is checked
  again every 5 s and the stream ends once the device is revoked or its user may
  no longer view: within 5 s of a revocation made through this process, within
  20 s of one made elsewhere. Other calls see a revocation within 15 s.
- **One replica**: seq, the lease, the open streams and the cache live in the process
  (`LIVE_REGISTRY`, built by the Node entry). Several replicas would need a shared
  seq and lease (e.g. in Redis); the stream already fans out through the shared
  screens' hub (`live:<churchId>`), Redis Pub/Sub when `REDIS_URL` is set. Each
  message is parsed, and its event serialized, once for all the streams. A restart
  can lose the states of its last 250 ms: the apps then start again from the seq
  the stream's `hello` gives. Roll out with `maxSurge: 0`, so two processes never
  run `/live` at once.
- **Limits**: a body of 128 KiB at most (413 `too_large`); 200 streams per church,
  4 per device (a device's next stream closes its oldest);
  `LIVE_RATE_LIMIT_PER_MINUTE` (default 600): `PUT`s and lease calls per device,
  stream opens per IP (429 `rate_limited`).
- **Behind a proxy**, as the shared screens: the stream sends
  `X-Accel-Buffering: no`; give the ingress a read timeout well over 15 s.
- **Change-log notices**: after each accepted `POST /sync/churches/:id/changes`
  every live stream of the church gets `changes` `{ seq, prevSeq, segment,
  deviceId }` (`segment` as head.json lists it; null when the write moved the
  path, so readers start over), and the route's answer carries the same `prevSeq`
  and `segment`. Followers fetch the segment at once instead of at their next poll.

### The mesh (`?mesh=1`, `…/signal`, `…/ticket`, `/live/ticket-key`)

Pages and the church PC that run WebRTC connect to each other directly, so live
changes and change notices also travel peer to peer; the backend only introduces
them. The clients' side is in the app's `service/live-mesh/`.

- **Peers**: `GET …/stream?mesh=1` makes the stream a mesh peer (`PeerInfo`:
  `peerId`, `isServer`, `canControl`; peers never learn which device or user is
  behind one). Its `hello` adds `peers` (the others, the most recent first), its
  `ticket`, `ticketKey`, `iceServers` (STUN only) and `now` (the backend's clock,
  which tickets expire by); it alone gets `peer-join`, `peer-leave` and its
  `signal`s. Plain streams (the browser server's worker) are never peers. One mesh
  peer per device (its newer one closes the older, announced as leaving); 30 per
  church, with one place kept for the church PC: the 30th browser gets 429
  `too_many_peers`.
- **Signals**: `POST …/signal { from, to, data }` (`control_room.view`, 16 KiB at
  most, limited per device): `from` must be a mesh stream of the caller's own device (else 403), `to`
  a mesh peer of the church (else 404 `no_such_peer`). The target's stream gets
  `signal { from, data }`, where `from` is the backend's record of the sender, never
  what it claims.
- **Tickets**: each peer shows its peers a ticket, `base64url(JSON claims)` +
  `.` + `base64url(Ed25519 signature)`, claims `{ v: 1, churchId, peerId, isServer,
  canControl, exp }` (10 min; `POST …/ticket { peerId }`, `control_room.view`, gives
  a fresh one for the caller's own stream). Peers check the signature with
  `ticketKey` (also public at `GET /live/ticket-key`, cached an hour), the church,
  the signaling peer id and `exp` (`verifyPeerTicket` is the reference). The key's
  seed is HMAC-SHA256(`SYNC_SECRET`, `live-peer-ticket-v1`): the same on every
  replica, never stored, and a new one whenever `SYNC_SECRET` changes.
- The peer list is in the process too (one replica, as the rest).

## Encrypted chat log (`/chat/*`)

Each church's chat, through this service, so its apps chat without the church
PC (CH-237). Devices seal every message with the church's chat key
(AES-GCM, made by the PC); the backend stores the sealed messages and puts them
in order, but can't read them. Routes in `src/routes/chat.ts`, the rest in
`src/chat/`; documented in `/sync/openapi.json`.

- **Off by default**, per church: a super admin turns it on in the admin panel
  (Churches → a church → Cloud chat: `PUT /admin/api/churches/:churchId/chat-log
  { enabled }`, audited), kept as `chatLog` in the church state and shown as
  `chatLog` in the member and admin church lists. While it is off every route
  answers 403 `chat_not_enabled`.
- **Routes**, under `/chat/churches/:churchId/messages`, with the same device
  tokens as /sync:
  - `POST { messageId, keyId, ciphertext }` (`chat.use`): `ciphertext` is the
    sealed envelope, base64url, at most 4 KiB decoded (413 `too_large`). Answers
    201 `{ seq, at, duplicate: false }`; a resend of a `messageId` the same device
    already used (in its newest 100-200 messages) is not stored again: 200 with
    the first one's `seq` and `duplicate: true`.
  - `GET ?after=<seq>&wait=<0-25>&oldestSeq=<seq>` (`chat.use`): the messages after `after`,
    oldest first, at most 200 (`more`: call again at once), with `cursor` (the
    next `after`) and `oldestSeq` (everything before it is gone: cleared or past
    90 days, so a device drops what it keeps of it). With `wait`, a call with
    nothing new waits up to that many seconds and answers as soon as a message
    or a clear comes (a long poll on the shared screens' hub, `chat:<churchId>`,
    so it works across replicas): new messages reach open apps within about a
    second. With `oldestSeq` (the previous answer's), a clear made since
    answers at once too. A device opens the chat with one call without `wait`.
  - `DELETE` (`chat.manage`): clears the chat; seqs go on after it. A clear
    drops every reference to the cleared messages, so a resend of one is a new
    message. Clears racing each other, or one that stopped midway, leave the
    chat writable: the next clear finishes the job.
- **Storage**: pages of up to 100 messages (256 KiB of ciphertext) at
  `chat/<churchId>/<first seq, 12 digits>.bin` in the private states bucket
  (`S3_STATE_BUCKET`), sealed again (AES-256-GCM, a key derived from
  `SYNC_SECRET` for this purpose alone, the page key as associated data), so the
  bucket holds no message, id or device in clear. Only the newest page takes
  appends, conditional on its ETag (`If-None-Match: *` for a new page): racing
  appends on any replica retry, so none is lost or reordered. Each page carries
  the previous page's message ids, so resends are found across a page break.
  A process keeps each church's newest page for up to 15 s, so a church's long
  polls cost one bucket read; its own writes and other replicas' notices
  replace or drop it (never with an older one: a log's last seq only grows).
  A long poll lists only once its church's subscription is on (Redis
  subscribes are async), dropping the page kept from before it.
- **Retention**: an hourly job (`runChatRetention`, Node) deletes the pages whose
  messages are all older than 90 days and trims the page they end in; the newest
  page always stays, so seqs go on. Lists never answer older messages, even
  before the job runs.
- **Auth**: tokens are checked against the church state cached for 15 s, as
  /live does (`readCachedChurch`), dropped whenever this process writes the
  church: a device removed through this backend (one replica) is refused at
  once; with several replicas, within 15 s on the others. A waiting list call
  checks its caller again before it answers.
- **Limits**, on the shared rate limiter (Redis when `REDIS_URL` is set):
  `CHAT_RATE_LIMIT_PER_MINUTE` (default 300) calls per device;
  `CHAT_USER_RATE_LIMIT_PER_MINUTE` (30) and `CHAT_USER_RATE_LIMIT_PER_DAY`
  (100) messages per member, all their devices together (the PC: 30 a minute
  for its own, no daily limit, as it sends for everyone at the church); and
  `CHAT_CHURCH_APPENDS_PER_MINUTE` (120, `src/chat/constants.ts`) messages per
  church, all its devices together, counted only once the member's limits
  passed (429 `rate_limited`, logged); a JSON body of at most 8 KiB. Each
  church's log keeps at most `CHAT_CHURCH_MAX_BYTES` (100 MB): each new page
  lists the church's pages and deletes the oldest past it, as the retention
  does, never the newest (`capChatLog`). A member's daily limit keeps what
  they alone send in 90 days under half of it, so only the church as a whole
  makes it drop history. Errors are `{ error, code }`; every answer is `Cache-Control:
  no-store`.
- **Clients** follow `docs/backend-endpoint.md` ("When the backend is down"):
  a deadline on every call (a long poll's is its `wait` plus the read deadline),
  retries with backoff, and an outage reported, not thrown.

## Church profiles and public pages (`/sync/owner/…/profile`, `/sync/public/*`)

A church's name, city, country and **slug**, its address on the web app
(`https://hub.radiocrestin.ro/<slug>`). Code: `src/churchProfile/`, routes
in `src/routes/churchProfile.ts`, documented in `/sync/openapi.json`.

- **Naming**: the owner (`cho_` ticket) sends `PUT /sync/owner/churches/:id/profile`
  `{ name, city, country, slug? }`. Without a slug the church keeps its
  own, or gets one from its name and city ("Biserica Creștină Emanuel",
  Arad → `emanuel-arad`: diacritics dropped, the words every church's name
  has left out (`src/churchProfile/dropCommonWords.ts`), the city left out
  when the name ends with it, a `-2`…`-10` or random suffix when taken). A slug is 3–60 lower-case
  letters and digits in at least two hyphenated words, never one of
  `RESERVED_SLUGS` (`src/churchProfile/reservedSlugs.ts`: every top-level
  path the hub host uses; import it, don't copy it). A slug another
  church has answers `409 slug_taken` with a free `suggestion`.
- **Before it is named**, every church still has an address on the web
  app (`/<slug>/…`): a slug from its PC's name (`iosif-laptop.local` →
  `iosif-laptop`; an all-digit or one-word name takes the suffix rule),
  given the first time a device asks (`ensureChurchAddress`). It is
  unlisted: no public page, no search, no shared library under it, then or
  once named; it leads only the church's own devices home
  (`GET /sync/churches/by-slug/:slug/device`, with a device token).
- **Uniqueness**: `public-slugs/<slug>.json` (state bucket, private) names
  the church a slug leads to (`unlisted: true` for a PC-name slug), created
  with `If-None-Match: *`. The church's last five old slugs keep leading
  to it; older ones are freed.
- **Public page**: `public-profiles/<churchId>.json` (state bucket) holds
  only what the page may show; `GET /sync/public/churches/:slug` reads
  it (an old slug too: compare its `slug`), rate-limited per IP
  (`PUBLIC_RATE_LIMITER`, 120/min; `PUBLIC_RATE_LIMIT_PER_MINUTE` on Node)
  and never cached (`no-store`), so a change or a page taken down shows on
  the next read. Never the church id (a device of the church recognises
  its page by `churchMatch`, SHA-256 of `church-page:<churchId>`), read
  path, tokens, users or owner.
- **Search**: `GET /sync/public/churches?query=` finds named churches whose
  slug holds every word of the query (at least 3 letters, at most 10
  results), for the web app's "find your church"; it answers only what
  their pages show (name, city, country, slug), rate-limited and never
  cached like the page (`src/churchProfile/searchPublicChurches.ts`).
- **Short links** carry the church's address and a token, nothing else:
  a join link `/<slug>/join#t=<chs_…>` finds the church, its read path and
  the PC's room (which the PC keeps current: `PUT …/pc-room`) by
  `GET /sync/churches/by-slug/:slug/device`; a screen link
  `/<slug>/screen/<id>#g=<scr_…>` finds its relay and rooms by
  `GET /sync/churches/by-slug/:slug/screen-link`, kept by its maker
  (`PUT /sync/churches/:id/screen-links/:tokenHash`, the token's SHA-256).
  Both are rate-limited like the public pages, and refuse an unknown
  address like a bad token (401).
- **By the token alone**: a phone that joined with v0.1.118 or older kept
  its token, not its church; `GET /sync/device` finds it, so the phone opens
  with the PC off. Each device is marked as it is made
  (`device-churches/<keyed hash of the token>.json`, state bucket,
  `src/sync/deviceIndex.ts`); a church's devices from before, the next time
  its PC says its room (`PUT …/pc-room`, once a start).

## Livestream videos (`/sync/churches/:id/videos`, `/videos/*`, `/video-page/*`)

Where each of a church's livestreams can be watched, live and afterwards.
The hub keeps their addresses, never video: it plays from the church's own
S3 storage. Code: `src/churchVideos/`, routes in
`src/routes/churchVideos.ts`; the whole picture is in
`docs/livestream-hub.md` (Watch pages).

- **The church** (`livestream.use`): its PC publishes a video, new or
  changed (`PUT …/videos/:videoId`, 32 hex characters the PC makes); its
  devices list them, remove one, make or replace the secret page's link
  (`POST …/video-page`) and turn it off. A video removed never comes back
  under its id; the list holds the newest 2000, or fewer when their titles
  and addresses are long (768 KB in all).
- **Anyone** with a video's id reads that one video, rate-limited per IP
  and never cached, without the church id. The secret page takes its token
  as `Authorization: Bearer vp_…`; a replaced one is refused at once and
  the pages it opened are told to close. At most 500 are open at once.
- **Never a whole list at once**: the secret page and the church's devices
  get the newest 60 videos (or 32 KB), then the older ones on request
  (`?before=<startedAt>`). Calls that read a church's list have their own
  limit per IP (`VIDEO_LISTS_RATE_LIMIT_PER_MINUTE`). A page that stops
  reading is sent nothing more once 30 changes wait for it; when it reads
  again it ends, and opens anew as things are.
- **Storage requests** (`POST …/storage-request`): a church without S3
  storage asks for some. The admin panel lists the ones waiting; a new one
  is also emailed to `ADMIN_ALERT_EMAIL`, where email is set up.
- **Where it is**: `church-videos/` in the private state bucket, sealed:
  each church's list, and each video on its own under its id, so a visitor
  costs one small read however many videos the church has; plus a pointer
  per page token, under the token's SHA-256. Open pages get each change
  whole and read nothing again.

## Feedback (`/feedback`)

`src/routes/feedback.ts` and `src/feedback/`. The app's server passes on what
a person sends with the sidebar's Feedback button: a message (at most 5000
characters), a picture of the page with their drawing and notes (at most
5 MB), an optional email, and the page, window size and versions.

- **Private**: kept in cloud backup's private bucket, under
  `feedback/messages/` and `feedback/pictures/`; never published, sent on or
  answered back. Only the admin panel's Feedback section lists them, opens a
  picture and deletes them (`/admin/api/feedback`), audited like the rest.
- **No key in the app**: anyone may call it, so it is limited per IP:
  `FEEDBACK_RATE_LIMIT_PER_MINUTE` (default 5) and
  `FEEDBACK_RATE_LIMIT_PER_DAY` (default 50).
- **Kept a year**: the backup maintenance deletes older ones.
- Without cloud backup's bucket, or on the Worker, it answers 503
  (`not_configured`).

## Cloud backup (`/backup/*`)

Free backups of a church's database, only for people signed in with Google
(no guest or anonymous path). The API, its limits and its errors are in
`/backup/openapi.json` (code: `src/backup/`, routes in
`src/routes/backup.ts`).

- **Sign-in**: the PC opens `/backup/sign-in` with its loopback callback, a
  nonce and the SHA-256 of a verifier it keeps; Google (PKCE, `openid email`,
  verified email only) answers `/backup/callback`, which hands the PC a
  five-minute grant. The PC swaps grant + verifier for a one-hour access
  token and a 180-day refresh token (`chba_`/`chbr_`, HMAC-signed with
  `BACKUP_SECRET`, bound to the Google `sub` and to the PC's session
  family). Refresh tokens are single use: a reused one ends every session of
  the account. Signing out ends the PC's family; deleting the account, all.
- **What a backup is**: an encrypted **user part** (the church's own data:
  settings, users, programs, history, bookmarks, its own and edited songs,
  every song's usage) and an encrypted **manifest** (the user part's hash,
  the blobs it needs), plus plaintext **resource blobs** (Bible
  translations; the slides of unedited library songs): content-addressed
  by SHA-256, immutable, under a random per-account prefix, sent only when
  the account doesn't store them yet. The split is the app's
  (`app/apps/server/src/service/backup/cloud/resources/planResources.ts`).
- **Layout** (private, unlisted bucket): `accounts/<HMAC(sub)>/account.json`
  (usage counter, blob reference counts, quota override, sessions,
  backups, and the email for the admin panel); `backups/<HMAC(sub)>/<id>/`
  (`user.chb`, `manifest.chb`); `blobs/<HMAC(sub)>/<random>/<sha256>`;
  `index/accounts.json` (admin search); `admin/audit/` (audit log).
  Uploads and downloads go straight to the bucket through presigned URLs:
  parts and downloads valid 15 minutes; whole files (manifest, blobs) 5
  minutes, only for blobs still unstored, signed for their exact
  Content-Length and `If-None-Match: *` (never overwritten).
- **Encryption**: the app encrypts the user part and manifest (AES-256-GCM,
  a fresh key per backup) and wraps that key with the account key from
  `GET /backup/key`, derived from `BACKUP_KEY_SECRET` and the `sub`: the
  bucket alone can't read them, and the same account restores after a
  reinstall by signing in. Restore checks every hash before replacing
  anything.
- **Quota**: 2 GiB per Google account (`BACKUP_QUOTA_BYTES`), or an admin's
  override, counting every backup's user part and manifest plus each blob
  once. The record's usage counter and blob refs are changed only by
  compare-and-swap: an upload reserves what it adds at start (past the
  quota: refused, nothing is deleted to make room), sizes are read back at
  completion, a blob no backup needs is deleted. `GET /backup/usage`
  answers used, reserved and quota bytes.
- **History**: a backup expires 30 days after it was made
  (`BACKUP_RETENTION_DAYS`). No other pruning.
- **Free tier** (each overridable): 512 MiB an upload (`BACKUP_MAX_BYTES`),
  24 uploads a day (`BACKUP_UPLOADS_PER_DAY`), 2 in flight. Per IP (60/min)
  and per account (30/min): the `BACKUP_RATE_LIMITER` and
  `BACKUP_ACCOUNT_RATE_LIMITER` bindings on Cloudflare; on Node, Redis or
  memory (`BACKUP_RATE_LIMIT_PER_MINUTE`,
  `BACKUP_ACCOUNT_RATE_LIMIT_PER_MINUTE`). The IP is `CF-Connecting-IP`
  only (Cloudflare's, or the Node server's resolved address).
- **Upkeep** (`src/backup/runBackupMaintenance.ts`; cron triggers on the
  Worker, timers on Node): hourly, multipart uploads unfinished after 6
  hours are aborted, backups past 30 days expire, and objects no record
  lists (older than any presigned URL) are swept; daily, every account is
  recomputed from the bucket (blob refs, usage; lost objects unlisted).
  Each account is handled on its own: one bad record never stops the rest.
- **Deleting an account** erases everything under `accounts/<id>/`,
  `backups/<id>/` and `blobs/<id>/` (multipart uploads aborted, the record
  last). Only a tombstone stays, `tombstones/<id>.json`: the pause, an
  admin's quota override, the uploads of the last 24 hours, and when it was
  deleted (no email, no Google id, no backup data). It is written before
  anything is removed, while the record is marked deleting (a sign-in then
  gets 409; the upkeep finishes a deletion left unfinished). A new sign-in
  with the same Google account takes those limits back; the tombstone
  stays until the hourly upkeep purges it 90 days after the deletion, or an
  admin purges it earlier (audit-logged).

**Settings** (secrets; unset = `/backup` answers `503 not_configured`):

| Name | |
|---|---|
| `BACKUP_SECRET` | Signs tokens, admin sessions and the OAuth state (`openssl rand -hex 32`). Rotating it signs everyone out. |
| `BACKUP_KEY_SECRET` | Derives account ids and account keys (`openssl rand -hex 32`). Never rotate it: losing it loses every backup. |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION` | The private bucket, path-style, with multipart uploads and conditional writes (`BACKUP_S3_REGION` defaults to `auto`) |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | Read, write, list and multipart on that bucket only |
| `BACKUP_S3_PRESIGN_ENDPOINT` | Optional: the bucket's public address for presigned URLs, when the service reaches it on another (e.g. inside a cluster) |
| `BACKUP_REDIRECT_URI` | The sign-in's callback, registered on the Google client (in `wrangler.toml`; default `<this service>/backup/callback`) |

**The bucket**: no public access and no listing for anyone but the service;
it must enforce signed headers on presigned URLs (Content-Length). Lifecycle
rules (backstops to the hourly upkeep): abort incomplete multipart uploads
after 1 day; expire objects under `backups/` after 32 days. Never a rule on
`blobs/` (a blob a recent backup still needs can be older than 30 days) or
`accounts/`.

### Admin panel

`src/admin/`: list accounts (searchable by email), see an account's
backups and usage against its quota, change its quota (0-50 GiB, or back to
the default), pause or resume its uploads, reconcile its usage, delete it
(typing its email to confirm), and read the audit log.

It is also where the [feedback](#feedback-feedback) people send is read
(`adminFeedbackRoutes.ts`, under `/admin/api/feedback`), and where the Church
Hub Library is curated (`adminLibraryRoutes.ts`,
under `/admin/api/library`): the queue of songs churches sent, each with its
lyrics, note and likely duplicates; approve one as a new library song, merge
it into a library song, or reject it; and the featured sources every app
offers. The service publishes the library itself, with the app's
song-formats (`app/packages/song-formats`, imported as
`@church-hub/song-formats/*` through tsconfig `paths`). Admins
curate; `LIBRARY_CURATORS` still may, through `/sync/libraries/church-hub`,
for released apps that have the old curator page.

- **Network**: served only by the Node runtime, never the Worker: at
  `/admin` on its own listener (`ADMIN_PORT`, `ADMIN_HOST` default
  `127.0.0.1`, cluster-internal, which alone serves `/metrics`), and at
  `<ADMIN_PUBLIC_BASE>/admin` on the one public base `ADMIN_PUBLIC_BASE`
  names (`src/node/createHubFetch.ts`), e.g. the hub's `/api` base, so
  `https://hub.example.org/api/admin`; every other base answers 404. One
  base keeps one cookie scope and one Google callback to register. The page
  uses relative links, so it works under a base's path prefix, beside a web
  app served on the same host.
- **Identity**: a Google sign-in through better-auth on the panel's base
  (`/admin/sign-in`, Google's answer at `<base>/sync/owner/callback`,
  then `/admin/finish`; on the admin listener the base is its own address,
  e.g. register `http://localhost:8788/sync/owner/callback` for a
  port-forward), then the allowlist: `ADMIN_GOOGLE_SUBS` and/or
  `ADMIN_EMAILS` (Google-verified; Apple and email-code sign-ins are never
  admins), checked again on every call. Nobody is an admin while both are
  empty. On a public base the same sign-in is the web app's, and signing out
  of the panel signs the web app out too.
- **Session**: one hour, in a `__Secure-chadmin` cookie (HttpOnly, Secure,
  SameSite=Strict, `Path` = the panel's path, so no other page of its host
  is sent it). Every changing call needs the session's `X-CSRF-Token` and a
  request from the panel's own pages (`Sec-Fetch-Site: same-origin`, the
  `Origin` host = `Host`, a `Referer` under the panel's path).
- **Rate limit**: every request counts against `PUBLIC_RATE_LIMITER` per IP;
  on a public base without one the panel answers 503.
- **Audit**: every call a signed-in admin makes and every admin sign-in is
  appended to `admin/audit/` (a new object each, never overwritten): who,
  what, which account or church, when, the status, and before/after for
  changes. Calls refused without a signed-in admin and refused sign-ins are
  only counted (`/metrics`), so nobody signed out can flood the log.

**Super admins on the web app.** The same allowlist makes an account a
Church Hub super admin on the web app (its church menu, and its Admin page
at `/admin`). Signing in there with Google (the owner sign-in, returning
to the web app's `/login` address) an allowlisted account also gets an
admin ticket (`cha_`, an hour), and its kept sign-in renews `chma_`
tickets for 12 hours; an Apple or email-code sign-in of the same email is
a member's. Only those tickets give an admin's powers on the member routes
(`src/routes/members.ts`), the allowlist checked again on every call; an
owner ticket (`cho_`) or a member ticket (`chm_`) is a member's, whoever
holds it.
With it, `GET /sync/member/churches` lists every church (the admin's own
first, the rest a page at a time, searchable; only the page's states are
read), `GET /sync/member/libraries` every shared library, and
`POST /sync/member/churches/:id/devices` opens any church as its first
active super admin: the device is named `Church Hub admin — <email>` in the
church's devices, lasts 12 hours and only while the account is on the
allowlist (refused on use otherwise; every 15 minutes a sweep revokes it,
which moves the church's read path), and the opening and the revocation are
in the audit log (`open_church`, `revoke_admin_device`). Without the audit
log (cloud backup's bucket) nobody can open a church as an admin (503).
Nothing an admin's device does outlives it: a device it adds is bound to
the same account and expiry (named after the admin, audited as
`add_device_as_admin`, swept with it), and it may neither move the church's
read path nor give a user a new web sign-in email (`403 admin_device`).

**One sign-in for the web app and the panel.** On the base the panel is
served on, the panel's page renews its own session from the web app's
(`…/session/refresh`, called from the panel: a cookie scoped to the
panel's path, for an account still on the allowlist, audited as a
`sign_in` `via: web_session`), and the panel's own Google sign-in is the
web app's too (one better-auth session on the base); signing out of either
ends both (the web app's in every browser). The panel's API takes its own cookie only, never a ticket:
a super admin's web session reaches it only through that renewal, from the
panel's own page, within the session's 12 hours and while the account is on
the allowlist. Its "Open web app"
link is `WEB_APP_URL` (default `/login` on the panel's host, which signs
in and opens the web app's church menu).

| Name | |
|---|---|
| `ADMIN_PORT` | The admin listener's port (unset = no listener). Must differ from `PORT` |
| `ADMIN_HOST` | Its address (default `127.0.0.1`; `0.0.0.0` in a pod, behind an internal-only Service) |
| `ADMIN_PUBLIC_BASE` | The one public base (`PUBLIC_BASE_URL` or one of its aliases) the panel is also served on, at `<base>/admin`; unset = the admin listener only |
| `ADMIN_GOOGLE_SUBS`, `ADMIN_EMAILS` | Comma-separated allowlist (the panel, and super admins on the web app) |

**Metrics** (admin listener only, `GET /metrics`, Prometheus text):
`churchhub_admin_signin_total{result="success|failure"}` and
`churchhub_admin_refused_total` (API calls without a signed-in admin), per
replica, for an alert on repeated failures. No emails or addresses in labels.

## Self-hosted (Node)

`src/node/server.ts` serves the same app on Node 24 (or Bun) without
Cloudflare: Redis replaces KV and the rate limiters (memory outside
production). It writes nothing to the
local disk, so it runs with a read-only root filesystem.

```bash
npm ci && npm run build:node        # dist/server.mjs, and dist/releases-worker.mjs, its process for the release copies
PORT=8787 node dist/server.mjs      # or, in development: bun src/node/server.ts
```

It reads the settings of [Cloud sync](#cloud-sync-sync) and
[Production Deployment](#production-deployment) from the environment
(`SYNC_SECRET`, `S3_*`, `YOUTUBE_*`, `COOKIE_ENCRYPTION_KEY`,
`ALLOWED_ORIGINS`, `DRIVE_REDIRECT_URI`, `BETTER_AUTH_SECRET`,
`APPLE_*`; `YOUTUBE_SCOPE`, `DRIVE_SCOPE`, `COOKIE_NAME` and
`COOKIE_MAX_AGE` default to `wrangler.toml`'s values), plus:

| Name | |
|---|---|
| `REDIS_URL` | `redis://:<password>@<host>:6379`: signaling, the rate limits and the shared screens' and offers' Pub/Sub, shared by every replica. Required when `NODE_ENV=production` unless `SINGLE_INSTANCE=true`; elsewhere unset = this process's memory |
| `SINGLE_INSTANCE` | `true` = exactly one replica runs, so production may leave `REDIS_URL` unset: signaling rooms and the rate limits live in its memory and reset on restart |
| `TRUSTED_PROXY_CIDRS` | Comma-separated CIDRs of every proxy in front: the ingress pods, plus any outer proxy the ingress trusts. Only a peer inside them may pass the client address in `X-Forwarded-For`, which is read from the right, skipping these addresses; required in production (the server refuses to start without it), empty elsewhere = trust nobody |
| `PUBLIC_BASE_URL` | This service's public base, an origin with an optional path prefix (`https://hub.example.org/api`), for the links it hands out (the listener page, the sign-in callbacks) instead of the request's `Host` (also honoured on Cloudflare). A request under the prefix reaches the routes without it (`src/node/createHubFetch.ts`) |
| `PUBLIC_BASE_URL_ALIASES` | Other public bases the same service answers on, comma-separated (e.g. an older host). A request on one gets its links and its Google callbacks (`YOUTUBE_`, `DRIVE_`, `BACKUP_REDIRECT_URI`, each kept only when it is on that base, and better-auth's `<base>/accounts/callback/*`) on that base, so a sign-in comes back to the host it started on; register every base's callbacks on the Google client. Church Hub's own layout: `docs/backend-endpoint.md` |
| `SYNC_RATE_LIMIT_PER_MINUTE` | Per-IP limit of `POST /sync/churches` (default 3, as on Cloudflare) |
| `SHARED_SCREENS_RATE_LIMIT_PER_MINUTE` | Shared screens: viewer streams per IP, writes per channel (default 1200) |
| `VIDEO_LISTS_RATE_LIMIT_PER_MINUTE` | Livestream videos: calls per IP that read a church's whole list, the secret page's openings among them (default 120) |
| `LIVE_RATE_LIMIT_PER_MINUTE` | Live state: `PUT`s and lease calls per device, stream opens per IP (default 600) |
| `CHAT_RATE_LIMIT_PER_MINUTE` | Chat log: calls per device (default 300) |
| `CHAT_CHURCH_RATE_LIMIT_PER_MINUTE` | Chat log: messages per church (default 120, `CHAT_CHURCH_APPENDS_PER_MINUTE`) |
| `CHAT_USER_RATE_LIMIT_PER_MINUTE` | Chat log: messages per member, all their devices together; the PC's own (default 30, `CHAT_USER_APPENDS_PER_MINUTE`) |
| `CHAT_USER_RATE_LIMIT_PER_DAY` | Chat log: messages per member a day, not the PC's (default 100, `CHAT_USER_APPENDS_PER_DAY`) |
| `SIGNAL_RATE_LIMIT_PER_MINUTE` | Per-IP limit of the signaling relay's unauthenticated writes: listeners' offers and released apps' rooms (default 300, as `SIGNAL_RATE_LIMITER` on Cloudflare). A hosted room's host is never counted |
| `PORT`, `HOST` | Listen address (default `8787`, `0.0.0.0`) |

The resolved client address replaces any `CF-Connecting-IP` the client sent.
At startup it checks the sync buckets for conditional writes
(`src/sync/probeConditionalWrites.ts`), again after 2, 10 and 30 seconds
while they fail; until one passes, `/sync` answers `503 not_configured`, and
each failure is logged with the store's status, error code and ETag form.

`bun scripts/compareBackends.ts <reference URL> <candidate URL>` sends the
calls released apps make to two deployments and prints every difference in
status, CORS and security headers, redirects and JSON shape: run it before
pointing apps at a new deployment.

**Images** (both for `linux/amd64`, built without emulation on any host):

```bash
# Both from the repository root (the backend imports app/packages/song-formats).
docker buildx build --platform linux/amd64 -f churchhub-backend/Dockerfile \
  -t <registry>/church-hub-backend:<tag> --push .
docker buildx build --platform linux/amd64 -f app/apps/client/deploy/Dockerfile.public \
  -t <registry>/church-hub-web:<tag> --push .
```

The backend image is distroless Node (user 65532, no shell, port 8787). The
web image is the public web app (`bun run build:public`) on unprivileged,
slim nginx (user 101, port 8080, needs a writable `/tmp`), with SPA fallback, PWA
cache headers and a CSP that allows `index.html`'s inline scripts by hash.

## Google Cloud Console Setup

### 1. Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the **YouTube Data API v3**:
   - Navigate to **APIs & Services** > **Library**
   - Search for "YouTube Data API v3"
   - Click **Enable**

### 2. Configure OAuth Consent Screen

1. Go to **APIs & Services** > **OAuth consent screen**
2. Select **External** user type (or Internal if using Google Workspace)
3. Fill in the required fields:
   - **App name**: ChurchHub
   - **User support email**: Your email
   - **Developer contact email**: Your email
4. Click **Save and Continue**
5. Add scopes:
   - Click **Add or Remove Scopes**
   - Search for and select: `https://www.googleapis.com/auth/youtube.force-ssl`
   - Click **Update**
6. Add test users (if in testing mode):
   - Add the Google accounts that will test the integration
7. Complete the wizard

### 3. Create OAuth 2.0 Credentials

1. Go to **APIs & Services** > **Credentials**
2. Click **Create Credentials** > **OAuth client ID**
3. Select **Desktop app** as the application type
   - Note: Desktop app type is recommended because it requires PKCE and allows the client secret to be embedded (per Google's guidelines)
4. Name it (e.g., "ChurchHub Desktop")
5. Click **Create**
6. Copy the **Client ID** and **Client Secret**

### 4. Add Redirect URIs

1. In the OAuth client settings, add these **Authorized redirect URIs**:

   **Development:**
   ```
   http://localhost:8787/auth/youtube/callback
   ```

   **Production:**
   ```
   https://churchub-backend.radiocrestin.ro/auth/youtube/callback
   ```

2. Click **Save**

## Local Development

### 1. Install Dependencies

```bash
cd youtube-oauth-worker
npm install
```

### 2. Configure Environment Variables

Copy the example file and fill in your values:

```bash
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars`:

```env
YOUTUBE_CLIENT_ID=your-client-id-from-google
YOUTUBE_CLIENT_SECRET=your-client-secret-from-google
YOUTUBE_REDIRECT_URI=http://localhost:8787/auth/youtube/callback
COOKIE_ENCRYPTION_KEY=your-32-byte-hex-key
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:8086
```

Generate an encryption key:

```bash
openssl rand -hex 32
```

### 3. Run Development Server

```bash
npm run dev
```

The worker will be available at `http://localhost:8787`

### 4. Test the Flow

1. Start your ChurchHub app (should be running on `http://localhost:3000`)
2. Navigate to the livestream settings
3. Click "Connect YouTube"
4. Complete the OAuth flow in the popup

## Production Deployment

### 1. Deploy to Cloudflare

```bash
npm run deploy
```

### 2. Configure Production Environment

Create `.prod.vars` with your production values:

```env
YOUTUBE_CLIENT_ID=your-client-id
YOUTUBE_CLIENT_SECRET=your-client-secret
YOUTUBE_REDIRECT_URI=https://churchub-backend.radiocrestin.ro/auth/youtube/callback
COOKIE_ENCRYPTION_KEY=<generate with: openssl rand -hex 32>
ALLOWED_ORIGINS=https://churchub-backend.radiocrestin.ro,http://localhost:3000
```

Then deploy. `deploy.sh` checks `.prod.vars` (no empty or placeholder
values, required keys present) and uploads every value as a Worker secret
with the new version (`wrangler deploy --secrets-file`), so none of them is
stored as a plain-text variable:

```bash
npm run deploy:prod
```

### 3. Configure Custom Domain (Optional)

The `wrangler.toml` is configured to use `churchub-backend.radiocrestin.ro`.

To set up the custom domain:
1. Go to Cloudflare Dashboard > Workers & Pages
2. Select the worker
3. Go to **Settings** > **Triggers** > **Custom Domains**
4. Add `churchub-backend.radiocrestin.ro`
5. Cloudflare will automatically configure DNS and SSL

### 4. The old address's signaling calls

`wrangler.legacy-relay.toml` is a second, much smaller Worker: it passes
`/signal/*` on the old address to the current backend, so released versions
no longer use this Worker's KV. How to put it live, check it and undo it:
[docs/backend-endpoint.md](../docs/backend-endpoint.md), "The old address".

### 5. Point the app at it

The app finds its backend with `getBackendBaseUrl()`: a release build bakes
it in, and `CHURCH_HUB_BACKEND_URL` overrides it on one machine. How to move
the app to another backend: [docs/backend-endpoint.md](../docs/backend-endpoint.md).

## Security Considerations

| Feature | Implementation |
|---------|---------------|
| PKCE Code Verifier | Encrypted with AES-256-GCM in HTTP-only cookie |
| State Management | Encrypted cookie with origin validation |
| XSS Protection | Strict postMessage origin validation |
| Token Security | Server-side exchange, client secret not exposed to browser |
| Replay Prevention | One-time cookie consumption, 10-minute TTL |
| Transport Security | HTTPS enforced, HSTS headers |

## Troubleshooting

### "Invalid or missing origin" error

- Ensure the app's origin is in the `ALLOWED_ORIGINS` list
- Check that the origin is being sent correctly (via header or query param)

### "State expired" error

- The OAuth flow took longer than 10 minutes
- Try again with a faster network connection

### "Token exchange failed" error

- Verify the Google OAuth credentials are correct
- Check that the redirect URI matches exactly in Google Console
- Ensure the YouTube Data API is enabled

### Cookies not being set

- Ensure `SameSite=Lax` is compatible with your setup
- Check browser dev tools for cookie warnings
- Verify HTTPS is being used in production

## Architecture

```
┌─────────────────┐     ┌──────────────────────┐     ┌─────────────────┐
│   ChurchHub     │────>│  YouTube OAuth       │────>│   Google OAuth  │
│   Client App    │     │  Worker (CF)         │     │   Server        │
└─────────────────┘     └──────────────────────┘     └─────────────────┘
        │                        │                           │
        │  1. Open popup         │                           │
        │  ─────────────>        │                           │
        │                        │  2. Generate PKCE         │
        │                        │  3. Set encrypted cookie  │
        │                        │  4. Redirect to Google    │
        │                        │  ─────────────────────>   │
        │                        │                           │
        │                        │  5. User authorizes       │
        │                        │  <─────────────────────   │
        │                        │                           │
        │                        │  6. Exchange code         │
        │                        │  ─────────────────────>   │
        │                        │                           │
        │                        │  7. Receive tokens        │
        │                        │  <─────────────────────   │
        │                        │                           │
        │  8. postMessage        │                           │
        │  <─────────────        │                           │
        │                        │                           │
        │  9. Store tokens       │                           │
        │  (in main app server)  │                           │
        │                        │                           │
```

## License

MIT
