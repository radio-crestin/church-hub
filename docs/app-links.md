# App links: hub links that open the store app
How links to `https://hub.radiocrestin.ro` open the store app (`ro.radiocrestin.churchhub`) instead of the web app, and how the web app offers that app on phones.
Open it when you deploy the hub, change a store ID or signing key, add a top-level path, or check why a link opens the browser instead of the app.

## What the hub serves
iOS and Android open a link in the app only after they have fetched one file from the hub and found the app in it:

| Path | For | Content |
|---|---|---|
| `/.well-known/apple-app-site-association` (no extension) | iOS (Universal Links) | `applinks` for app ID `CKFK7S3569.ro.radiocrestin.churchhub`: every path except those in `NOT_APP_PATHS` |
| `/.well-known/assetlinks.json` | Android (App Links) | `delegate_permission/common.handle_all_urls` for package `ro.radiocrestin.churchhub` and its signing keys' SHA-256 fingerprints |

Both must answer `200` with `Content-Type: application/json` straight away: no redirect, no sign-in, no bot challenge (Cloudflare's bot protection must let Apple's and Google's fetchers through), and never the web app's page.

The public build writes both files into `dist-public/.well-known/` (`deploy/appLinkFiles.ts`, added by `publicAppBuild.ts`). Its nginx (`deploy/nginx.conf`) serves them as JSON with no SPA fallback, and the service worker leaves them to the network. On the hub, `/.well-known/*` falls under "everything else", which goes to the web app ([backend-endpoint.md](backend-endpoint.md#one-host)). Routing and Cloudflare rules live in the private infrastructure repository: whatever fronts the hub must pass these two paths to the web app unchanged.

## Which paths open the app
`NOT_APP_PATHS` (`app/apps/client/src/features/app-banner/appLinkPaths.ts`) lists the paths the app never opens: `/`, `/en`, `/en/*`, `/landing/*`, `/og/*`, `/robots.txt`, `/sitemap.xml` (the landing page), `/api/*`, `/cdn/*` (the backend and the bucket), `/demo`, `/demo/*` (the landing's demo) and `/login`, `/login/*` (Google's sign-in return). Every other path is a web-app page the app opens: a church's page, its join and screen links, song links, `/join`, `/admin`.

They are whole path segments (`/en` and `/en/*`, not `/en*`), so a church whose address starts with those letters (`/english-church`) still opens in the app. A new top-level path that isn't a web-app page goes into this list, as well as into `RESERVED_SLUGS` ([backend-endpoint.md](backend-endpoint.md#one-host)).

The app itself must claim the same host: the associated domain `applinks:hub.radiocrestin.ro` on iOS, and on Android an `https` intent filter for `hub.radiocrestin.ro` with `android:autoVerify="true"` that accepts every path.

## Store IDs and signing keys
They are all in one file: `app/apps/client/src/features/app-banner/storeIds.ts`.

| Constant | Value | When it changes |
|---|---|---|
| `IOS_APP_ID` | `CKFK7S3569.ro.radiocrestin.churchhub` (team ID + bundle ID) | never, once published |
| `APP_STORE_ID` | `6846588018`, the app's numeric Apple ID (App Store Connect › App Information) | never, once published. Safari's Smart App Banner names it; empty, iPhones would get no banner. |
| `ANDROID_PACKAGE`, `PLAY_STORE_URL` | `ro.radiocrestin.churchhub` | never, once published |
| `ANDROID_CERT_FINGERPRINTS` | Google Play's app-signing key `1E:84:…:2E:71`, which Play re-signs every Play Store install with, and the upload key `AB:57:…:0A:58`, for the builds we sign ourselves | when a key changes: a new key is one more line in the array. Both SHA-256s are in Play Console › App integrity › App signing. A phone verifies the hub's links only for an app signed with a listed key. |

After a change, rebuild and deploy the web app (`bun run build:public`, `deploy/Dockerfile.public`). How the store builds are signed: [mobile-apps.md](mobile-apps.md#releasing-to-the-stores).

## How to check
- **The files:** `curl -sI https://hub.radiocrestin.ro/.well-known/apple-app-site-association` and the same for `assetlinks.json`. Both should answer `200` and `content-type: application/json`, with no `location` header.
- **Apple:** iPhones read the file from Apple's CDN, not from the hub: `https://app-site-association.cdn-apple.com/a/v1/hub.radiocrestin.ro` shows the copy Apple holds. A change reaches phones only once the CDN has fetched the file again.
- **Google:** the Digital Asset Links API `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://hub.radiocrestin.ro&relation=delegate_permission/common.handle_all_urls` lists the statements Google reads, and the [Statement List Generator and Tester](https://developers.google.com/digital-asset-links/tools/generator) checks them for the package and a fingerprint. On an Android phone with the app installed, `adb shell pm get-app-links ro.radiocrestin.churchhub` shows whether the host is `verified`, and `adb shell pm verify-app-links --re-verify ro.radiocrestin.churchhub` checks it again.
- **e2e:** `e2e/web-app-open-in-app.spec.ts` checks that the public build serves both files as JSON and that the service worker leaves them alone. `e2e/app-banner.api.spec.ts` checks the path list.

## "Open in the app" on the web app
The public web app offers the store app on phones and tablets, on the paths the app opens (`features/app-banner`, started from `src/publicApp.tsx`):
- **Android:** once the page shows, a banner at the top of the page; the page moves down below it (`--top-inset` in `styles.css`), so the page's own header and bottom bar stay clear. Its **Open** button is an intent link: `intent://hub.radiocrestin.ro<path?query#hash>#Intent;scheme=https;package=ro.radiocrestin.churchhub;S.browser_fallback_url=<Play Store page>;end`. It opens the same page in the app, or the Play Store page when the app isn't installed. Closing the banner is remembered in `localStorage` (`church-hub-app-banner-dismissed`). Its code loads only on Android.
- **iPhone and iPad:** Safari's own Smart App Banner, from an `apple-itunes-app` meta tag (`app-id=6846588018, app-argument=<the page's address>`). Its button opens the page in the app, or the App Store page when the app isn't installed.
- Never on a computer, inside the app (Tauri), on the landing's paths or on the demo.
