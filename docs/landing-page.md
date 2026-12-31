# Landing page

How the public landing page at hub.radiocrestin.ro/ is built, served and refreshed (its screenshots, its release links, its words).
Open it before you change the page, deploy it, or retake its screenshots.

## What and where

- **The page:** `app/apps/landing`, a static site: React components rendered to HTML at build time (`scripts/prerender.tsx`), one small script (`src/client/`) for the header's menus, the hero's tour and live demo, the story's sticky room, the downloads, the star count and the language switch, and the app's own colour tokens (`app/apps/client/src/styles/tokens.css`) and design rules (`DESIGN.md`). Its direction (the hero slab, the Sunday run-of-show) is in `app/apps/landing/.impeccable/surfaces/src-pages-landingdocument-tsx.md`.
- **Languages:** Romanian at `/`, English at `/en/`. The words are in the client's locale files, namespace `landing` (`app/apps/client/src/i18n/locales/{ro,en}/landing.json`).
  - An inline script in `<head>` (`src/pages/languageScript.ts`) sends a visitor to their language before the first paint: the language chosen with the RO / EN switch (kept in localStorage, `church-hub-landing-locale`) wins; else the first of the browser's languages the page has; else English.
  - Crawlers and automated browsers (`bot`, `crawl`, `spider`, `Lighthouse`, `HeadlessChrome`, …) are never redirected, so search engines index both pages; both carry `hreflang` alternates, with `x-default` on `/`.
- **Links:** every URL it points to (GitHub, the hub's downloads, privacy, contact, the web app's sign-in at `/login`, its dashboard at `/present` and its demo at `/demo`) is in `src/site.ts`.
- **The header** (`src/components/SiteHeader.tsx`, `src/client/navigation.ts`): Product and Resources menus, RO / EN, GitHub with its stars, and Sign in. A browser that already has a church in the web app (its binding in localStorage, `church-hub-church-binding`) sees "Open the app" (`/present`) instead: an inline script (`src/pages/churchScript.ts`) checks only that the key is there, before the first paint, and never reads it.
- **The hero** (`src/components/HeroScene.tsx`, `src/client/tour.ts`): the app on a laptop and the church's screen beside it, played as a guided tour of eight steps (`src/tour.ts`: the screenshot, the pointer, the slide on the screen, the caption). It plays on its own once on screen, except under reduced motion; Space pauses, ← → step, clicking the app pauses it.
  - **Try it yourself** (`src/client/demo.ts`): on a screen 64rem or wider it frames the web app's demo in the laptop and its screen on the church's, only when clicked (about 1.5 MB before it opens, the song library and Bibles, 11 MB, after it); narrower, it is a link to `/demo`. The tour holds still until the visitor goes back to it.
- **The download button** (`src/components/DownloadCta.tsx`, `src/client/downloadMenu.ts`) is a split button, in the hero and the closing section: the main part downloads the visitor's installer, the caret opens a menu of every installer (version, size).
- **Tests:** `app/apps/client/e2e/landing-*.spec.ts` (the page, the header, the download menu, the live demo) build the page against saved releases (`e2e/fixtures/landing-releases.json`) and serve it as static files; the demo's spec puts the web app behind it on the same host.

## Build

```sh
cd app/apps/landing
bun run build
```

- **Output:** `dist/`:
  - `index.html` (Romanian) and `en/index.html` (English)
  - `landing/…`: the script, the stylesheet, the fonts, the screenshots and the link-preview images, all with a content hash in their names
  - `robots.txt`, `sitemap.xml` and the favicons
- **The release:** the build bakes in the newest installers from the hub's copies ([release-downloads.md](release-downloads.md)): each system's installer from the newest stable release that has one, else from the newest pre-release that has one and is sure to have passed its full tests (`src/release/pickDownloads.ts`), with its size.
  - Only pre-releases up to v0.1.129 are sure to: they were published after their tests passed, later ones before (`src/release/passedFullTests.ts`; [auto-update.md](auto-update.md)). With no version for Linux to offer, the button names no file, and a note beside it and one under the list say there is none yet.
  - In the browser, the page asks the hub for the versions (`/cdn/releases/index.json`, which Cloudflare keeps 5 seconds) and updates the version, the date, the sizes and the links.
  - The download buttons name the installer for the visitor's computer (`src/client/detectSystem.ts`, `src/release/chooseInstaller.ts`): the system from the user agent, the chip from Chromium's client hints (`navigator.userAgentData.getHighEntropyValues(['architecture'])`). Safari and Firefox cannot tell an Apple Silicon Mac from an Intel one: they get Apple Silicon, with a link to the Intel build. Windows on ARM gets a `church-hub-windows-arm64-v-…` installer when a release has one (its row then appears), else the x64 one with a note that Windows 11 runs it through emulation. Linux on ARM and phones get a note instead of a file.
  - The header's GitHub button shows the repository's star count once GitHub answers (kept an hour too); without an answer it is a plain link.
  - A build that cannot reach the hub still works: its links are the hub's fixed addresses (`/cdn/releases/latest/<installer>`), and the browser fills in the rest.
- **Variables:** `LANDING_RELEASES_FILE=<releases.json>` uses saved releases instead of the hub's; `LANDING_OUT_DIR=<dir>` builds somewhere else than `dist/`.
- **Preview:** `PORT=4173 bun run preview` serves `dist/` with the same caching as production.

## How the host serves it

`dist/` is plain files, meant to share hub.radiocrestin.ro with the web app:

- **Pages:** `/` → `index.html` and `/en/` → `en/index.html`, with `Cache-Control: no-cache`; `/en` redirects to `/en/`. The same goes for `/robots.txt`, `/sitemap.xml` and the favicons.
- **Assets:** `/landing/*` gets `Cache-Control: public, max-age=31536000, immutable`. The folder is never `/assets/`, which is the web app's, so the two outputs can be copied into one root.
- **The rest:** every other path (`/login`, a church's `/<slug>`) belongs to the web app.
- **The demo:** `/demo` and `/demo/screen` are the web app's embeddable demo, which the page may frame: `docs/landing-demo.md`.
- **The web app's service worker** answers navigations within its scope. Its `navigateFallbackDenylist` must keep `/` and `/en/` out of it (`/^\/$/`, `/^\/en\/?$/`), or a visitor who installed the web app never sees the landing page again.
- **The web app's manifest** (`/site.webmanifest`, from `app/apps/client/public/`) is the only one on the hub: the landing links none, so the browser offers to install the web app, never the landing. Its `id` is `/`, so the app installed from any page (`/<slug>`, `/<slug>/songs`, `/present`) is one app and keeps its identity; its `start_url` is `/present`, which opens the browser's church (under `/<slug>/`) or the guest app, never the landing at `/`; its `scope` is `/`, the only path that covers every church's. One manifest for all churches: the church is the browser's (its binding), not the install's. Safari on iOS may open the page that was added to the Home Screen instead of `start_url`; both are the web app's.
- **Content-Security-Policy:** the page has three inline scripts that run before the first paint, the language redirect, the theme and the church check (`src/pages/languageScript.ts`, `themeScript.ts`, `churchScript.ts`), and two JSON blocks that never run (structured data, and the release and words the script reads). `app/apps/landing/deploy/writeSecurityHeaders.ts <out.conf> dist/index.html dist/en/index.html` writes headers that allow the scripts by their hashes (`deploy/securityHeaders.ts`). The page also connects to `https://hub.radiocrestin.ro` (the versions) and `https://api.github.com` (the star count) and loads only its own files; its only frames are the demo's, on the same host (`default-src 'self'`).

## Retake the screenshots

The screenshots come from a real build on a fresh database with the bundled song library and Bibles, in both themes and both languages. `src/screenshots.ts` lists them, with their sizes and crops.

1. Build the client for a free port (`VITE_API_PORT=<port> VITE_SERVER_PORT=<port> bun run build` in `app/apps/client`).
2. For each of `ro-dark`, `ro-light`, `en-dark` and `en-light`:
   - Start a server on a fresh database: `NODE_ENV=production CLIENT_DIST_PATH=apps/client/dist DATABASE_PATH=<scratch>/<variant>/app.db PORT=<port> bun run apps/server/src/index.ts` in `app/`.
   - In `app/apps/client`, take the shots: `SCREENSHOT_PORT=<port> SCREENSHOT_THEME=<dark|light> SCREENSHOT_LANG=<ro|en> SCREENSHOT_OUT=<raw>/<variant> node scripts/readme-screenshots.ts`, all of them, or name a few (the hero's are `app-songs app-search app-slide-0 app-slide-1 app-slide-2 app-slide-3 app-bible app-live phone-songs`; each also writes where its pointer goes, in `targets.json`. The church day's are `program songs-search control-room-live stage-screen bible-search live-translation livestream-scenes songs-sung`, with `phone-songs` from the hero's: the computer's in a 1024 × 640 window with the sidebar's icons only, the stage screen and the phones whole; their screens' clocks stop at each chapter's hour).
   - Stop the server: each variant needs its own fresh database, or the demo data piles up.
   - The guest's phone in live translation is the relay's listener page, the same in every variant: start the relay (`NODE_ENV=development PORT=<relay port> HOST=127.0.0.1 ALLOWED_ORIGINS=http://127.0.0.1:<relay port> bun src/node/server.ts` in `churchhub-backend`), then `SCREENSHOT_RELAY_URL=http://127.0.0.1:<relay port> SCREENSHOT_OUT=<dir> node scripts/listener-screenshots.ts` in `app/apps/client`, and copy its `listener.png` into each variant's folder.
3. Encode them (ImageMagick 7 with AVIF): `bun run images <raw> [name …]` in `app/apps/landing`. It writes `src/assets/screenshots/<locale>/<name>-<theme>-<width>.<avif|webp>`.
4. When the hero's title or facts change, redraw the link previews from a served build: `LANDING_URL=http://localhost:4173 bun run og-images`, then build again.
