# Web app boot measurements
How fast the public web app (`bun run build:public`, hub.radiocrestin.ro) shows each kind of page on a phone's slow 4G, and how big its downloads are.
Open it before and after a change to the web app's start, its bundle or its service worker, to measure the change.

## The marks
The app marks its start in the Performance timeline (`church-hub:<step>`, `markStep` in `app/apps/client/src/features/public-app/utils/`); a trace shows them too.
- **FCP** (the browser's first contentful paint): the loading screen of `index.html`, before any script.
- **`shell-painted`**: React's first paint, a page of the web app's own (a song's link, a church's page) or the app's shell (`router.tsx`).
- **`content`**: the page's content on screen: a song's link or a church's page at their first paint (drawn from data fetched before they render), the app at its first route rendered.
- The app's own steps (`startWebApp.ts`): `app-start`; `app-requested`, the app's code (router and first page) starting to download, beside the PC's connection since P3; `pc-tried`, the PC reached or given up; `server-ready` (the browser's own server); `app-loaded`. The table's `web-app-boot.json` keeps every step of each visit (`steps`).

## Measure the pages
`app/apps/client/e2e/web-app-boot-scenarios.spec.ts`, opt-in (it takes about ten minutes). From `app/apps/client`, with the client built for your port:

```sh
VITE_API_PORT=<port> VITE_SERVER_PORT=<port> bun run build
CI=1 E2E_WORKERS=1 TEST_PORT=<port> E2E_BOOT_TIMELINE=1 \
  bunx playwright test e2e/web-app-boot-scenarios.spec.ts --reporter=line --retries=0 --output=<dir>
```

- Scenarios: a guest's first visit (`/present`), a song's link anonymous and on a device of its church, a church member with the PC reachable, on the browser's own server (remote access off: the PC's room closed), and with the PC gone without closing its room (its calls to the relay fail; the room stays registered), measured once the relay stops seeing it or after 150 s.
- Runs: **cold** (service worker blocked, HTTP cache emptied; a member keeps the church in the browser), **first** (a visitor's first visit, the service worker installing), **warm** (a second visit).
- The link is DevTools' Slow 4G for the page and its workers (`e2e/helpers/slow-network.ts`), with the public app served gzipped as nginx serves it. The PC's answers over WebRTC skip the link: they are neither slowed nor counted.
- Over HTTP/1.1 by default (six connections, each request waiting 563 ms on its own). `E2E_BOOT_HTTP2=1` serves the public app over https with HTTP/2, as the hub does (`e2e/helpers/public-app.ts`, a throwaway self-signed certificate); the link then tunnels each connection, each request still a round trip but all at once. Over HTTP/2 the link sees connections, not files: `req` counts connections and the heavy files column stays empty; `files` counts the page's own requests in both. Its warm runs are unreliable: a service worker over a self-signed certificate may never become ready (the guest's warm run hung on P2).
- It prints a table and writes `web-app-boot.json` (one row per visit) under `<dir>`: compare two runs' files to see a change.
- Columns: ms from the navigation to FCP, `shell-painted` and `content`; KB and requests over the link before `content`; `files`, the page's own requests before it (Resource Timing, its workers' left out); the heavy files among them (the browser server's worker, sqlite-wasm, the seed fixtures, the church's library).
- `e2e/web-app-boot-timeline.spec.ts` (same switch) follows a church the size of a real one through sign-in, first sync and reloads.

## Measure the start with the church computer on, off or slow
The last test of `app/apps/client/e2e/app-opens-at-once.spec.ts`, opt-in (about five minutes): how long a phone and a browser of a church take from opening `/songs` until its songs are there, at a phone's speed (the CPU held to a quarter), five starts each. From `app/apps/client`:

```sh
CI=1 E2E_WORKERS=1 TEST_PORT=<port> E2E_START_TIMES=1 \
  bunx playwright test e2e/app-opens-at-once.spec.ts --retries=0 --trace=off
```

## Measure the bundle
```sh
bun run build:public && bun run size:public            # report
bun run size:public --budget 100                        # the entry’s budget: fails over 100 KB gz
```
It prints the entry script and stylesheet, the largest files and the service worker's precache, as they go over the wire (gzipped where nginx gzips). It runs in no CI or release gate. The entry only picks the page (`src/publicApp.tsx`); each page's code loads when shown, so keep the pages' imports narrow: an index (`~/ui/button`, a feature's `index.ts`) can pull in the whole app. In the app, each route's component is its own chunk (`autoCodeSplitting`, `vite.config.ts`); the client's modules are declared free of side effects (`package.json` `sideEffects` lists the few that have some: add any new one), so an index no longer keeps what nobody uses; texts load per language (`src/i18n/config.ts`); a few groups keep a main page to about 15 files (`appChunks.ts`: the main pages' shared code, the app's icons, each language's shell texts; nothing the web app's own pages use); and what only a click needs (exports, the slide editor, the QR encoder) is imported when used.

## Results
Slow 4G on a MacBook, no CPU throttling; seconds from the navigation, KB and requests before `content`. **Baseline**: 2026-12-08, before the speed-ups (`perf/web-boot-measurements`). **P1**: the service worker precaches the shell only and installs after the content (`perf/web-sw-shell-only`). **P2**: an entry that only picks the page, each page's code and PostHog loaded when needed (`perf/web-small-entry`). **P4**: the app split by route, texts per language, exports and editors loaded when used (`perf/web-route-splitting`). Rows: `web-app-boot.json` of each run.

| Scenario | Run | Loading screen | Content (baseline → P1 → P2 → P4) | KB | Requests | Heavy before content (P2, P4) |
|---|---|---|---|---|---|---|
| Guest | cold | 1.3 | 88.2 → 86.8 → 87.7 → 84.0 | 13,541 → 13,542 → 13,391 → 12,767 | 19 → 20 → 40 → 56 | worker, sqlite-wasm, both fixtures |
| Guest | first | 1.2 | 98.7 → 87.9 → 92.1 → 84.5 | 15,944 → 13,593 → 13,442 → 13,004 | 87 → 30 → 51 → 66 | worker, sqlite-wasm, both fixtures |
| Guest | warm | 0.0 | 0.9 → 1.1 → 1.1 → 0.6 | 0 → 0 → 0 → 0 | 0 → 0 → 0 → 3 | – |
| Song link, anonymous | cold | 1.3 | 4.1 → 4.1 → 2.5 → 2.5 | 423 → 421 → 164 → 166 | 6 → 5 → 8 → 9 | – |
| Song link, anonymous | first | 1.2 | 4.1 → 4.1 → 2.5 → 2.5 | 423 → 421 → 164 → 168 | 7 → 5 → 8 → 9 | – |
| Song link, anonymous | warm | 0.0 | 0.6 → 0.6 → 0.6 → 0.6 | 0 → 0 → 0 → 0 | 1 → 1 → 1 → 1 | – |
| Song link, joined device | cold | 1.2 | 4.1 → 4.1 → 2.3 → 2.5 | 423 → 421 → 164 → 166 | 6 → 5 → 8 → 9 | – |
| Song link, joined device | warm | 0.0 | 0.6 → 0.6 → 0.6 → 0.6 | 0 → 0 → 0 → 0 | 1 → 1 → 1 → 1 | – |
| Member, PC reachable | cold | 1.2 | 14.7 → 14.7 → 15.1 → 14.8 | 1,369 → 1,367 → 1,216 → 738 | 20 → 19 → 40 → 56 | – |
| Member, PC reachable | warm | 0.0 | 3.9 → 4.8 → 4.3 → 4.8 | 14 → 12 → 12 → 12 | 8 → 9 → 8 → 10 | – |
| Member, browser server | cold | 1.3 | 17.9 → 17.9 → 20.1 → 17.8 | 2,203 → 2,201 → 2,050 → 1,577 | 27 → 26 → 47 → 63 | worker, sqlite-wasm |
| Member, browser server | warm | 0.0 | 2.1 → 1.9 → 2.0 → 1.9 | 1 → 1 → 1 → 1 | 6 → 6 → 6 → 7 | – |

`shell-painted` comes with `content` everywhere (within 70 ms). Bundle (both): entry 356 KB gz (1,115 KB raw), stylesheet 18 KB gz, router chunk 899 KB gz, worker 443 KB gz, sqlite-wasm 402 KB gz, fixtures 8,327 + 3,000 KB. Precache: baseline 141 files, 6,963 KB over the wire; P1 10 files, 416 KB (the page, icons, manifest, entry script and stylesheet), the rest kept once a page uses it. P1's gain is the guest's first visit, whose service worker no longer downloads the whole app beside it; the member's warm 3.9 → 4.8 is the PC's WebRTC answer varying between runs. P2: entry 91 KB gz (281 KB raw: React, i18next, the page picker), budget 100 KB; a song's page adds 5 KB gz, a church's 19, the sign-in 27, the app's start 23, the router chunk 941 KB gz (it took what the entry no longer holds); precache 150 KB. A song's link: 4.1 → 2.5 s. The members' cold runs vary by about 2 s: a second P2 run gave 14.4 and 18.0 s; more requests, as the app's code comes in smaller chunks, but less of it.

P4 (bundle): the app's router core (what every page of the app loads first) 941 → 165 KB gz (a 125 KB router chunk and 20 small ones), each route's own chunk 2–26 KB gz; a main page (songs, a song, the Bible, a program) adds 190–220 KB gz in 15–20 files: its own chunk, `app-pages` (128 KB gz, the code two or more main pages share) and `app-icons` (11 KB gz). Before those groups it was the same bytes in 70–80 files, half of them single icons, and members started 3–4 s slower over HTTP/1.1. The texts were both languages' in the router chunk (about 130 KB gz); now only the app's language's shell texts load, in one file (51 KB gz English, 57 KB Romanian), and Music's, Live Translation's and Privacy's with their pages. The PowerPoint writer, jszip, the slide editor (130 KB gz), the release notes, other languages' Bible book names and the QR encoder load when used. Entry 92 KB gz, precache 152 KB; the web app's own pages download the same files as on P2.

P2 and P4 measured in one session (2026-12-09, P2 = main's app code with this harness), seconds to content, cold unless said; KB over the link:

| Scenario | HTTP/1.1 P2 → P4 | HTTP/2 P2 → P4 | KB P2 → P4 |
|---|---|---|---|
| Member, PC reachable | 15.0 → 14.8 | 13.4 → 10.6 | 1,230 → 738 |
| Member, browser server | 18.0 → 17.8 | 17.4 → 15.1 | 2,070 → 1,577 |
| Song link, anonymous (cold / first) | 2.5 / 2.5 → 2.5 / 2.5 | 3.7 / 3.6 → 3.5 / 3.6 | 165 → 166 |
| Song link, joined device | 2.4 → 2.5 | 2.6 → 2.7 | 165 → 166 |
| Guest (cold) | 85.7 → 84.0 | 86.3 → 83.2 | 13,411 → 12,767 |

Over HTTP/2 the members start 2–3 s sooner; over HTTP/1.1 the two are level, P4 downloading 40% less in 56–63 requests (P2 40–48). The song link pays https's handshakes over HTTP/2 (3.5 s against 2.5) on both. Warm runs are the same on both over HTTP/1.1 (0.6 s, 1.9 s, 4.8 s: the PC's answer over WebRTC).

**Staged start** (2026-12-13, `perf/staged-app-start`): a guest and the demo open on the songs their first screens show (15 KB); the rest of the song library streams in once the page is on screen, then the Bibles. Measured once each, cold, over this link (`slow-network.ts`, gzipped as nginx serves) in a scratch harness, not this spec: a guest's content 84.3 → 13.5 s (about 1.5 MB before it); the demo framed by a landing page, ready (its song drawn, slide live) 81.1 → 14.2 s (1.5 MB; median of 3, 15.5 s before its loading page stopped fading, sqlite-wasm came beside the worker's script and the first songs inside it); the whole song library searchable 84 → 63 s (guest) and 78 → 63 s (demo), the Bibles in about 80 s both before and after. Streamed from the server's start instead, the library took the link from the demo's own code, loaded after its server is up: its song drew at 34 s, with 5.7 MB in.

**First sync in memory** (2026-12-14, `perf/first-sync`): a member's first sync of a 26,462-song church (`web-app-boot-timeline.spec.ts`, the worker's `Applied … remote change(s)` line, seconds from sign-in). On OPFS each slice's commit wrote again every page it touched, and the journal before it: 290 MB in ~60,000 writes for a 75 MB database, half the sync; the first read is now written in memory and saved in one write (`writeInMemory.ts`). Fast link: library applied 13.9 → 6.8 s; slow 4G: 116.5 → 106.8 s (the 10 MB snapshot's download is the rest). The browser server alone, sign-in to every song answered (polled through the page's API): 13.7–14.9 → 5.9–6.7 s on a MacBook, 21.0 → 8.7 s with V8 held to its baseline tiers (`--js-flags=--max-opt=1 --liftoff --no-wasm-tier-up`, a slower phone's stand-in: CDP's CPU throttling doesn't reach workers). The timeline's own `whole church in` row waits for /songs to show, which its member (no `displays.view`) holds behind the loading page's 10 s cap.

**Guest library in memory** (2026-12-14, `fix/guest-library-fill`): a guest's song library past its first songs (26,461 songs, the browser server alone: app answered to the whole library in, polled through the page's API as `waitForLibrary` does) now goes in on the database moved into memory and is saved in one write, like a church's first sync. MacBook: 16.7–17.0 → 8.5 s; V8 held to its baseline tiers (`--js-flags=--max-opt=1 --liftoff --no-wasm-tier-up`): 19.2–21.1 → 10.5–12.5 s. The commit before #478 measured the same as #478/#480 (16.6–16.9 s; 20.8–22.9 s slowed): those changes did not slow the guest path, which never took the first-sync path.

**Mixing's screens out of the core** (2026-12-26, CH-390): the router chunk had grown to 296 KB gz (979 KB raw), a third of it every section of Mixing: the lists that name the sections in an address (`?section=`, `?part=`) also held their pages. The names are files of their own now (`setupSectionKeys.ts`, `routingFxParts.ts`): 214 KB gz (687 KB raw), and Mixing's texts (152 KB raw) no longer load with every page. `e2e/landing-page-weight.spec.ts` keeps the chunk under 0.8 MB raw.

**The computer looked for behind the app** (2027-01-02, CH-503): a phone or a browser that holds its church opens on its own copy and no longer waits for the church computer. Median of five starts on iosif-linux-pc, v0.1.133 → CH-503, in seconds to the songs:

| Church computer | Phone | Browser |
|---|---|---|
| off | 5.6 → 2.6 | 5.4 → 2.6 |
| on, slow to answer | 12.0 → 3.7 | 48.6 → 4.6 |
| on | 2.4 → 2.2 | 2.2 → 2.2 |
