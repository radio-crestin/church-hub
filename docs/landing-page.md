# Landing page

How the public landing page at hub.radiocrestin.ro/ is built, served and refreshed (its screenshots, its release links, its words).
Open it before you change the page, deploy it, or retake its screenshots.

## What and where

- **The page:** `app/apps/landing`, a static site: React components rendered to HTML at build time (`scripts/prerender.tsx`), one small script for the slide stage and the downloads (`src/client/`, about 2 KB gzipped), and the app's own colour tokens (`app/apps/client/src/styles/tokens.css`) and design rules (`DESIGN.md`).
- **Languages:** Romanian at `/`, English at `/en/`. The words are in the client's locale files, namespace `landing` (`app/apps/client/src/i18n/locales/{ro,en}/landing.json`).
- **Links:** every URL it points to (GitHub, releases, privacy, contact, and the web app's sign-in at `/login`) is in `src/site.ts`.
- **Test:** `app/apps/client/e2e/landing-page.spec.ts` builds the page against saved releases (`e2e/fixtures/landing-releases.json`) and serves it as static files.

## Build

```sh
cd app/apps/landing
GITHUB_TOKEN=$(gh auth token) bun run build   # the token only raises GitHub's rate limit
```

- **Output:** `dist/`:
  - `index.html` (Romanian) and `en/index.html` (English)
  - `landing/…`: the script, the stylesheet, the fonts, the screenshots and the link-preview images, all with a content hash in their names
  - `robots.txt`, `sitemap.xml` and the favicons
- **The release:** the build bakes in the newest installers from GitHub's releases: each system's installer from the newest stable release that has one, else from the newest pre-release that has one (`src/release/pickDownloads.ts`).
  - In the browser, the page asks GitHub for the latest stable release (once an hour at most per visitor, kept in localStorage) and updates the version, the date and the links when there is a newer one.
  - A build that cannot reach GitHub still works: its links point to the releases page until the browser fetches them.
- **Variables:** `LANDING_RELEASES_FILE=<releases.json>` uses saved releases instead of GitHub; `LANDING_OUT_DIR=<dir>` builds somewhere else than `dist/`.
- **Preview:** `PORT=4173 bun run preview` serves `dist/` with the same caching as production.

## How the host serves it

`dist/` is plain files, meant to share hub.radiocrestin.ro with the web app:

- **Pages:** `/` → `index.html` and `/en/` → `en/index.html`, with `Cache-Control: no-cache`; `/en` redirects to `/en/`. The same goes for `/robots.txt`, `/sitemap.xml` and the favicons.
- **Assets:** `/landing/*` gets `Cache-Control: public, max-age=31536000, immutable`. The folder is never `/assets/`, which is the web app's, so the two outputs can be copied into one root.
- **The rest:** every other path (`/login`, a church's `/<slug>`) belongs to the web app.
- **The web app's service worker** answers navigations within its scope. Its `navigateFallbackDenylist` must keep `/` and `/en/` out of it (`/^\/$/`, `/^\/en\/?$/`), or a visitor who installed the web app never sees the landing page again.
- **Content-Security-Policy:** the page has one inline script, which sets the theme before the first paint (`src/pages/themeScript.ts`). `app/apps/client/deploy/writeSecurityHeaders.ts dist/index.html <out.conf>` writes headers that allow it by its hash. The page also connects to `https://api.github.com` and loads only its own files.

## Retake the screenshots

The screenshots come from a real build on a fresh database with the bundled song library and Bibles, in both themes and both languages. `src/screenshots.ts` lists them, with their sizes and crops.

1. Build the client for a free port (`VITE_API_PORT=<port> VITE_SERVER_PORT=<port> bun run build` in `app/apps/client`).
2. For each of `ro-dark`, `ro-light`, `en-dark` and `en-light`:
   - Start a server on a fresh database: `NODE_ENV=production CLIENT_DIST_PATH=apps/client/dist DATABASE_PATH=<scratch>/<variant>/app.db PORT=<port> bun run apps/server/src/index.ts` in `app/`.
   - In `app/apps/client`, take the shots: `SCREENSHOT_PORT=<port> SCREENSHOT_THEME=<dark|light> SCREENSHOT_LANG=<ro|en> SCREENSHOT_OUT=<raw>/<variant> node scripts/readme-screenshots.ts songs-view songs-list schedule-song livestream phone-songs bible`.
   - Stop the server: each variant needs its own fresh database, or the demo data piles up.
3. Encode them (ImageMagick 7 with AVIF): `bun run images <raw>` in `app/apps/landing`. It writes `src/assets/screenshots/<locale>/<name>-<theme>-<width>.<avif|webp>`.
4. When the title slide changes, redraw the link previews from a served build: `LANDING_URL=http://localhost:4173 bun run og-images`, then build again.
