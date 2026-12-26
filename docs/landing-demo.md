# Landing demo

The contract of the web app's embeddable demo (`/demo` and `/demo/screen`): what the landing page frames, the messages it hears, and how the demo stays apart from a visitor's own web app.
Open it before you embed the demo, change `app/apps/client/src/features/demo`, or touch the demo's headers.

## What it is

- **`/demo`** is the whole web app as a guest on the Church Hub library, its server running in the page (`features/browser-server`, mode `demo`) on a database in memory: fresh on every load, nothing stored.
  - It opens on the song view of "Cât de mare ești Isus" (Songs), as the phone app's demo does (`openDemoStartPage`, `features/demo/service/demoRoute.ts`), its first slide live, its key (Do major) and four songs in Bookmarks (`features/demo/service/seedDemo.ts`, its songs by exact title in `features/demo/demoSongs.ts`), past the first-run onboarding.
  - It opens on the songs its first screens show (those four, a songs list's first page: `songLibraryBuild.ts`); the rest of the library streams in after, seeded and indexed for search as it arrives, then the Bibles (`worker/fillSongLibrary.ts`); in a frame, once the visitor reaches for the app. Meanwhile the sidebar says "Loading songs…" and search covers the songs in so far.
  - Mixing is connected to the demo mixer (a simulated X32, `connectDemoMixer.ts`), run by its browser server in memory: the worker serves `/api/mixing` for the demo (`needsChurchPcInDemo` in `browser-server/worker/pcOnlyRoutes.ts`, never `/api/mixing/discover`), its `createDriver` is swapped for an in-memory one (`worker/shims/createDriver.ts`), and the Mixing page shows (`isSimulatedInDemo`). A mixer that fails to connect leaves the rest of the demo as it is.
  - In-app navigation stays in memory (a TanStack memory history): the frame's address stays `/demo`, and a reload starts the demo over.
- **`/demo/screen`** is what the demo projects: the app's own screen page (`/screen/<id>`), black until the demo is up. It runs no server: it uses the demo's, found among the other frames of the page that embeds both (or the demo window that opened it), over a `MessagePort` (`connectToServerIn`, `shareServer`); in a tab of its own, through its landing tab's demo session (below).
- **Display windows** the demo opens (Present on a screen) open `/demo/screen?screen=<id>`, never `/screen/<id>`, so they too stay on the demo's server.

The landing page's hero frames it (`app/apps/landing/src/client/demo.ts`, test `e2e/landing-demo.spec.ts`): on a wide screen it is what the visitor meets, loaded in the background, with "Watch the video tour" beside it; on a phone, on Save-Data or 2G, the tour plays and "Try the app" (the player's link, or the button over the app window under the pointer) loads it on request.

## URLs

| URL | Query | What |
|---|---|---|
| `/demo` | `lang=ro\|en` (else the browser's), `theme=light\|dark` (else the system's), `session=<id>` (its screen may open in a tab of its own) | The app |
| `/demo/screen` | `screen=<id>` (else the demo's primary screen), `session=<id>` (a tab of its own: the demo of that session), `lang=ro\|en` (its notice) | What the demo projects |

## Messages

Every message is posted with the page's own origin as `targetOrigin`, so only a same-origin landing hears them.

| Type | From → to | When |
|---|---|---|
| `{ type: 'church-hub-demo:ready' }` | demo → the embedding page | The demo's app is on screen: its loading page gone, its song open with the first slide live (its server up on its first songs); the rest of the library still loads. Framed, its loading page leaves without a fade: show the frame at this message |
| `{ type: 'church-hub-demo:started' }` | demo → the other frames of the embedding page | A demo's server starts; a screen frame on an older one reloads and connects to it |

## Embedding it

```html
<iframe src="/demo?lang=ro&theme=dark" width="1440" height="900" title="Church Hub"
  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"></iframe>
<iframe src="/demo/screen" width="640" height="360" title="Church Hub screen"
  sandbox="allow-scripts allow-same-origin"></iframe>
```

- **Size:** the app lays out for the frame's own width, so give the demo a laptop's (1440 × 900, like the hero's screenshots) and scale the frame down with a CSS `transform`. The song view's three columns need 1024 px or more; below 768 px it is the phone layout. The screen frame is 16:9.
- **Sandbox:** `allow-same-origin` is required (the demo's worker, and the screen reaching the demo's frame); `allow-forms` keeps its search fields and dialogs working; leaving out `allow-top-navigation` keeps it from navigating the landing.
- **Both frames on one page:** the framed screen finds the demo through `window.parent.frames`, so they must be siblings in the same document, same-origin with it. A screen in a tab of its own finds it by its session instead (below).
- **Reset:** reload the demo frame (`frame.contentWindow.location.reload()`); the screen frame follows it on its own.
- **Load after the page:** a cold start downloads the app, sqlite-wasm and the demo's first songs (15 KB) before it is ready, about 1.5 MB over the wire: about 0.4 s on a fast machine and a local server (Chromium), about 14 s on DevTools' Slow 4G. The rest of the library (8.2 MB of songs, 3 MB of Bibles) follows once the app is on screen, so it never holds the app's own code: about 7 s on a fast machine, a minute on Slow 4G. Framed, it waits until the visitor also reaches for the app (a pointer over it, a touch, a key: `whenVisitorReachesForDemo`), and so does the code of the app's other pages (`useWarmPagesWhenIdle`), so a visitor who only reads the landing never downloads them, nor spends the minute of a core the library takes to seed (`e2e/landing-page-weight.spec.ts`). Start it once the page has loaded and the browser is idle, with the frames near the screen, never on Save-Data or 2G, and show a picture of the view it opens on until it posts `ready`.

## The screen in a tab of its own

Once the hero's app is ready, clicking its church screen (or Enter on it: it is a link, `target="_blank" rel="noopener"`, "Open the screen in a new tab") opens `/demo/screen?session=<id>` in a new tab, in step with the app. Nothing goes through `window.opener` or the landing's page: the screen talks to the demo's server worker directly.

- **The session:** each landing tab has one (`app/apps/landing/src/client/demoSession.ts`): a random id, kept in the tab's `sessionStorage` so a reload keeps it, and held for the tab's life as the Web Lock `church-hub-demo-session:<id>`. A tab copied from it (Duplicate) finds the lock held and takes a new one, so two landing tabs never share one. The demo frame gets it as `/demo?session=<id>`.
- **The channel:** a demo with a session serves the other tabs of its session on the BroadcastChannel `church-hub-demo:<id>` (`demoTabSharing`): the same as the web app's tabs share one church server (`serveTabs` in the worker), each tab in a session of its own. The screen's tab joins it as a follower only (`followServer`, `joinDemoSession`): it never starts a server.
- **Reload, reset, close:** when the demo's server goes (its worker's lock frees: the landing reloaded, or its demo frame did), the screen's tab reloads and waits for the next demo of its session, which welcomes it once it starts: a reloaded landing comes back on the same screen tab. While it waits, it stays black; once the landing tab is gone (its session lock free for two seconds), it says so on black: "The demo was closed", with the way back. A landing tab reopened from history (its `sessionStorage` restored) takes the session again, and the screen joins it.
- **Where tabs can't share** (no Web Locks or BroadcastChannel, or Safari before 16): no session, and the screen is not a link.
- **Test:** `app/apps/client/e2e/landing-demo.spec.ts` (the church's screen in a tab of its own: in step, another landing tab never in it, back after a reload, closed with the landing).

## Kept apart from the web app

- **Storage:** an inline script at the top of `app/apps/client/index.html` replaces `localStorage` and `sessionStorage` with in-memory ones on `/demo*`, before any other script, seeded with `?lang` and `?theme`. The demo never reads or writes the web app's church binding, session or settings.
- **Database:** in memory only: no OPFS and no database lock, so a web app open in another tab is never refused or touched. Its session's locks and channel (`church-hub-demo-session:<id>`, `church-hub-demo:<id>`, and the server's and tabs' own ids) are names the web app never uses.
- **Nothing else:** no sign-in (its web session calls the backend for none: the hub's sign-in cookie is the visitor's own web app's), no sync, no service worker registered, no PostHog (`isPostHogDisabledRoute`).
- **Test:** `app/apps/client/e2e/web-app-demo.spec.ts`.

## Headers and hosting

- **Framing:** `/demo` and `/demo/screen` are served with `frame-ancestors 'self'`; every other page of the web app keeps `'none'`. `deploy/writeSecurityHeaders.ts` writes both header files (`security-headers.conf`, `demo-security-headers.conf`), and `deploy/nginx.conf` sends the demo's on `location ~ ^/demo(/screen)?/?$`.
- **Service worker:** `/demo*` is in the worker's `navigateFallbackDenylist` (`publicAppBuild.ts`): its precached page carries the app's headers, which forbid framing, so the demo always comes from the network. Workbox tests the denylist against the path and its query (`/demo?lang=ro`), so each pattern ends at a `/`, a `?` or the end; a pattern that stops at `/` or the end lets the worker answer `/demo?lang=ro` with the app's page, and the frame is blocked for anyone who has opened the web app.
- **The hub** sends `/demo` to the web app's container; `demo` is a reserved slug (`churchhub-backend/src/churchProfile/reservedSlugs.ts`).
