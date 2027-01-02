# The phone apps (Android, iOS)

The phone app is the Church Hub client in Tauri's mobile shell. It has no server of its own: it connects to the Church Hub computer, on the church Wi-Fi or, with remote access on, from anywhere over WebRTC.

## Connecting a phone

1. On the computer, open **Settings > Telefoane** (Phones) and pick the account the phone signs in with.
2. Scan the QR code:
   - with the phone's camera: the browser opens Church Hub on the hub's page, signed in to that account;
   - with **Scanează codul QR** in the app: the app connects at once.

The QR code is the hub's page with the way to the computer after the `#`, which no browser sends: `https://hub.radiocrestin.ro/pair#t=<sign-in>&remote=<room>&relay=<relay>&key=…&at=…&ice=…`. The phone reaches the computer over an encrypted link, straight on the church Wi-Fi or through the relay from anywhere, and refuses any computer but the one `key` names ([direct-link.md](direct-link.md)). A code from before (`http://<computer>:<port>/api/auth/user/<token>`) still signs a phone in, but never opens a terminal.

## Without a church computer

Paired with a church computer, the phone is the usual app. With no computer paired, it opens on a first screen (`app/apps/client/src/features/phone-start/`):
- **Connect to your church computer** (first): the pairing screen above. "Sign in" (Google, Apple), opening the user's churches as the web app does, will join it there.
  Under it, a quiet note for a church without the computer app yet: the phone controls Church Hub on the church computer, so it's installed there first, free for macOS, Windows and Linux. The hub's address, `hub.radiocrestin.ro`, is written out to type on the computer, and is a link to the landing page that opens in the phone's browser (`openExternalUrl`, the opener plugin; the landing's `/` is in `NOT_APP_PATHS`, so the app doesn't take the link back).
- **Try the demo**: the landing page's demo church (features/demo) on `/demo`, to try the app. Storage in memory, nothing kept, a fresh start each time, the landing page's songs bookmarked with their keys and the first one live, opened on Songs on that song, as on the web (`openDemoStartPage` in features/demo: every demo opens there, never on the app's start page or a page it would reopen). Offline, the first screen and its loading page say it needs the internet; a demo that can't start otherwise (its songs gone from the hub, say) says so, and is reported. The sidebar's last row, Settings > Server connection and the bar above every page lead back to the first screen.

Each view is a step in the page's history, so the phone's Back returns to the first screen. Pairing a computer always takes precedence (`needsApiUrlConfiguration` and `isPhoneDemo` in `config.ts`).

The app ships no song lyrics and no Bible text: the desktop and phone builds leave the library's seed fixtures out, the first songs the public build carries in its worker's script as well as the rest (`shipLibrary` in `browserServerBuild.ts`, set in `vite.config.ts`; only the public web build and the dev server have them, for their guest and demo). The phone's demo reads its songs from the hub (below). The Bible topics stay (references only). Churches add their own songs; default song lists are for later. The demo's Bible comes from Radio Crestin's Holy-Bible-XML-Format repository on GitHub, the one the church computer downloads Bibles from, release `v1.0.1`, read from `raw.githubusercontent.com` (which a webview may read; `github.com`'s redirect to it may not be). One public-domain version per app language, nothing else (`RADIO_CRESTIN_BIBLES` in features/phone-start):
- Romanian: **Cornilescu 1928** (`data/Romanian1928Bible.xml`, "Romanian Cornilescu 1928", public domain), not the revised Cornilescu (RCCV), which is copyrighted.
- English: **King James Version** (`data/EnglishKJBible.xml`, "English KJV", public domain). The repository has no World English Bible; in the UK the KJV stays under Crown letters patent.

### The demo's songs and built-in backgrounds from the hub

The phone app doesn't bundle the demo's songs, the themes' photos and videos or the built-in gallery files. Its demo server reads the public web app's copies on the hub, named by their content's hash, exactly as `build:public` publishes them (mode `link`):
- the demo's songs, the landing page's four (`DEMO_SONGS`) as the song library holds them: `https://hub.radiocrestin.ro/assets/demo-songs/demo-songs-<hash>.json` (`demoSongsBuild.ts`), seeded as the demo starts, as the web demo seeds them from its worker's script. Without them the demo doesn't start: its loading page says so and the failure is reported;
- the backgrounds: `https://hub.radiocrestin.ro/assets/theme-backgrounds/<name>-<hash>.<ext>` and `…/assets/default-backgrounds/…` (`themeBackgroundsBuild.ts`). When a file can't be fetched (offline, or gone from the hub), the slide shows its plain background colour and the "unavailable" mark; nothing retries in a loop. The desktop app downloads the church seasons' moving backgrounds, which it doesn't bundle, from the same place (`movingBackgroundDownloads.ts`).

A phone app built from a commit needs the hub to serve that commit's files: deploy the hub's web app before (or with) a phone build whose demo songs changed.

What the hub must guarantee for this, since an installed phone app is usually older than the hub:
- **CORS and byte ranges** (in this repo: `app/apps/client/deploy/nginx.conf`, location `/assets/`). The server in the phone's webview fetches the files from `tauri://localhost` (iOS) and `http://tauri.localhost` (Android); nginx answers with `Access-Control-Allow-Origin: *` and `Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges` (on a 404 too, so it reads as one), answers the preflight (`OPTIONS`: methods `GET, HEAD`, header `Range`) with 204, and serves `Range` as `206 Partial Content`: WebKit plays a video only from them. A 404 is never cached.
- **Old files stay** (infra, outside this repo). Each release's image holds only its own build, so the hashed files under `/assets/demo-songs/`, `/assets/theme-backgrounds/` and `/assets/default-backgrounds/` must be kept in the S3 storage the hub serves `/assets/` from, release after release, and keep answering after a newer build stops shipping them; the infrastructure repository sets that up. A name changes only when the file's content does, so an unchanged file keeps its URL from release to release.

## Remote access (away from the church Wi-Fi)

When **Acces de oriunde** is on, the computer keeps a room open on the church's signaling relay. The relay is the `/signal` routes of `churchhub-backend`, the Cloudflare Worker that live translation also uses.

It is on by default for phones: opening **Setări › Telefoane** turns it on, as making an invite does, unless someone turned it off there. It is never turned on at launch.

At start-up, the app opens an encrypted link to the computer: at its addresses on the church network ([direct-link.md](direct-link.md)), and through the relay beside it when it was paired with remote access on. Whichever answers first is used. Through the relay:

1. It leaves a WebRTC offer in the computer's room. The relay hands it to the computer at once (its request for offers is held until one comes; released computers that can't hold it look every 2 s), which answers with `werift` (`app/apps/server/src/service/remote-access/`).
2. One data channel then carries all of the app's traffic:
   - every request (`fetch`) and WebSocket to the computer's address;
   - media loaded by URL, which arrives as blob URLs (`useMediaUrl`). A file comes in small parts, as fast as the connection takes them and with other traffic going between them, and stops when the page no longer shows it (`tunnelProtocol`'s `stream`). Phone apps from before that still get it whole, up to 64 MiB.

   Thumbnails never load the files: the computer draws a small still of each gallery file once with FFmpeg and keeps it (`GET /api/media/backgrounds/:id/still`). A computer from before the network was encrypted is still called at its address, over plain http.
3. On the computer, the tunnel replays that traffic on a loopback listener of its own. The server counts those requests as coming from a device elsewhere, never from the computer itself. The phone signs in with its own account, like any LAN device. It gets no passwordless login, no pairing codes and no localhost-only routes.

Only STUN is used for now (Google's public servers). Two networks that both block direct connections, such as some strict corporate Wi-Fi, would need a TURN server, which isn't set up.

Turning remote access off closes the room and disconnects the phones.

## Added websites on a phone

A church can add websites to the sidebar (Settings › Sidebar). The desktop app lays a webview over its window for them; the phone app has none (`app/tauri/capabilities/mobile.json` refuses `create_child_webview` and page windows), so it shows them its own way (`features/sidebar-config/components/PhoneCustomPage.tsx`):
- the app first asks the site, through Tauri's HTTP client, whether it may be shown in a frame (`X-Frame-Options`, `frame-ancestors`);
- a site that allows it opens inside the app, with **Open in browser** above it;
- one that refuses, any `http://` one (Android's release build loads none inside the app, though a debug one does; the iPhone only the local network's), and YouTube on the iPhone (its player needs a web page around it) get a button that opens them in the phone's browser;
- one that can't be reached says so, with **Try again**.

WhatsApp Web is left out of the phone's menu (`utils/isHiddenOnPhone.ts`): it is made for computers, and the phone has its own WhatsApp. Its address opens the start page. The church's sidebar settings and the desktop app keep it.

## Links that open the app

With the app installed, the phone opens the hub's links (`https://hub.radiocrestin.ro/…`) in it, on the page the web app shows for them (`app/apps/client/src/features/app-links/`):
- a church's app page (`/<slug>/songs/12`): the same page (`/songs/12`) on the computer the phone is paired with;
- a screen link (`/<slug>/screen/<n>#g=…`): that screen, shown with the phone's own account;
- a song's link (`/<slug>/song/<id>`) or a shared screen's (`/<slug>/watch#c=…`): the web app's page of it, read from Church Hub's backend. It needs no computer, opens on a phone not paired yet, and leads back to the app;
- an invite (`/<slug>/join#t=…`, or an older `/join#c=…`): the phone joins that church (below);
- a church's own address (`/<slug>`): the app's home.

A phone not paired yet asks to connect first, then opens the page.

The app reads the backend through Tauri's HTTP client (`relayFetch`). Its own copy of the church (below) runs in a worker, which has no Tauri: the backend's CORS list lets the app's two origins in (`tauri://localhost`, `http://tauri.localhost`), with no cookies. The app reads a shared screen's relay, a song's sync service and an invite's service and relay only on Church Hub's own backends (`churchHubBackendUrl`): a link naming any other host gets the hub's instead, so a crafted link can't send the phone's HTTP client to its own network.

### Joining by an invite
An invite ("Invită în aplicație") joins the phone to the church, its computer on or off (`app/apps/client/src/features/phone-join/`):
1. The sync service says, for the invite's device token, whose device it is, where the church computer answers (its remote access room and relay) and where this device reads the church in the cloud. That is enough to join: the phone keeps it as the church's binding, with the device token.
2. At every start two things begin together (`public-app/service/openChurchHere.ts`): the phone's own copy of the church (the church server's code in a worker, its database in the phone's storage, synced through Church Hub Cloud with the invite's rights) and the search for the computer (over WebRTC, signed in with the device token as the invite's user, `POST /api/auth/device-login`). The app opens on whichever is ready first, nearly always the copy, so nothing waits for the computer. The copy opens without internet too. Only a church that isn't in the cloud waits for its computer on the loading page.
3. The computer found, the app goes on there by itself (`features/app-runtime/`, `moveToChurchPc.ts`), on the same page and without starting over: once the user's hands are free (no text unsaved, nothing typed, pressed or scrolled, no dialog open), and what was changed is saved and sent. The server code left behind goes on until the copy is whole and everything is sent, then stops (`leaveOwnCopy.ts`). Until the computer answers it is looked for every 20 seconds, and a sign in the title row says whether it is being looked for or off. The computer gone, the app starts over on its copy.

A part of the app that keeps something of its server outside React and React Query (an id, a time, a queue) says how it lets go of it with `onServerChange` (`app-runtime/service/serverChange.ts`): after a move another server answers.

A phone **paired by code** keeps no copy of the church. Once it connected before, its app opens at once too (`connectBehindApp.ts`): what the pages ask waits for the computer, and a notice says so when it can't be reached. The web app does both the same way: on a device of a church, and on a computer paired by code.

**With the computer off**, songs, the Bible, programs and chat work; the projector, the Mixer and the music are the computer's, and their pages say so. The church's own Bibles come from the cloud, where the computer puts them after a sync (`server/src/service/cloud-bibles/`); until it did, the phone reads the public domain one in its language.

**What can go wrong, and what the phone says** (`showNoChurch.ts`): the invite was taken back or the person removed (the church and everything of it leaves the phone); the church never sent its library to the cloud (it works only with its computer on); no internet on a first join. Each has its message and **Try again**.

`http://church-pc.invalid` is the tunnel's own address, answered only inside the app. No screen shows it: the phone shows the church's name (`isTunnelAddress`).

The computer is reached from anywhere only with **Acces de oriunde** on: an invite names no address on the church Wi-Fi. A phone already connected to a church computer asks before it switches, unless the invite is for the same computer's room. Pairing by the computer's QR code later replaces the invite's pairing.

Which links the phone hands to the app:
- Android: `plugins.deep-link.mobile` in `app/tauri/tauri.conf.json`, the app's intent filter. It lists paths rather than taking every path: Android can't leave out `/login` (Google's sign-in return) or the backend's `/api/…` pages, which a verified catch-all would take from the browser. A church's own address and its public pages stay in the browser there.
- iOS: the hub's `apple-app-site-association`, which the web app's build writes next to `assetlinks.json`. How the hub serves both: `docs/app-links.md`.
- The web app's Android banner: `churchhub://hub.radiocrestin.ro/<path>`, any path, read as the same https link. Only its intent (which names the app's package) uses this scheme, so it takes no link from the browser.

The iOS App ID `ro.radiocrestin.churchhub` (team `CKFK7S3569`) needs the Associated Domains capability. The build adds `applinks:hub.radiocrestin.ro` to the app's entitlements.

## Building

The phone builds compile the client only (`tauri.android.conf.json`, `tauri.ios.conf.json`), with `bun run build:phone`: the desktop app's client, its built-in backgrounds linked on the hub (above). The sidecar, projector windows, screen sharing and audio player are desktop-only (`[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]` in `app/tauri/Cargo.toml`). `app/tauri/gen/` is generated and not committed: run `init` first in a fresh checkout, and again (after deleting `gen/android` or `gen/apple`) whenever `@tauri-apps/cli` is upgraded, since its project templates change with it. Both phone configs set the desktop `bundle.resources` to `null`, so the client dist, MIDI, sample music and backgrounds stay out of the phone bundles. `tauri-plugin-keep-screen-on` is vendored in `app/tauri-plugins/` because the published 0.1.4 sets `targetSdk` in its Android library, which the Android Gradle Plugin 9 template rejects. `tauri-plugin-keyboard-inset` (there too, Android only) ends the app above the on-screen keyboard: Android 15 and later draw the app edge to edge, so the keyboard would cover the page without the page being told. How the page follows a phone's keyboard, in the apps and in a browser: `app/apps/client/src/ui/layout/follow-keyboard.ts`.

### Icon and name

The phone apps show the app icon (DESIGN.md › App icons) and **Church Hub** under it, not Tauri's defaults:
- **Icon**: `init` writes Tauri's template icons into `gen/`. `app/scripts/mobile/copyPhoneIcons.ts` replaces them with the repo's: `app/tauri/icons/ios` goes into the Xcode project's `Assets.xcassets/AppIcon.appiconset`, and `app/tauri/icons/android` into the Android project's `res` (the adaptive icon too). It runs right after `bun run ios:init` and `bun run android:init`, and before every phone dev and build (`beforeDevCommand` and `beforeBuildCommand` in both phone configs), so the release scripts get it too. To change the icon, render new files into `app/tauri/icons/ios` and `app/tauri/icons/android`; never edit `gen/`. The iOS files must be RGB, with no alpha channel: App Store Connect refuses an app icon that has one (ITMS-90717), even a fully opaque one, and `tauri icon` always writes RGBA. Flatten them with `magick <file> -alpha off -define png:color-type=2 <file>`.
- **Name on iOS**: `CFBundleDisplayName` in `app/tauri/Info.ios.plist`, which every iOS dev and build merges into the project's `Info.plist`. `tauri.ios.conf.json` keeps the product name `church-hub`, so the `.app`, `church-hub.ipa`, the Xcode project and its scheme keep their names.
- **Name on Android**: `productName` in `tauri.android.conf.json`. `init` writes it into `strings.xml` (`app_name`, `main_activity_title`), so a `gen/android` made before it still says church-hub: delete it and run `bun run android:init` again.

The desktop app is named Church Hub too (`productName` in `tauri.conf.json`); its executable keeps the name `church-hub` (`mainBinaryName`). How installs from before the rename update: [auto-update.md](auto-update.md#the-rename-to-church-hub).

### Android (Windows, Linux or macOS)

Tibi PC already has these. Elsewhere, install:
- JDK 17;
- the Android SDK command-line tools, then `sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;27.2.12479018"`;
- `rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`.

Set the environment, then build from `app/`:

```sh
export ANDROID_HOME=<sdk> NDK_HOME=<sdk>/ndk/27.2.12479018 JAVA_HOME=<jdk-17>
bun run android:init                                  # once: generates tauri/gen/android
bunx tauri android build --apk --target aarch64 --ci  # release, unsigned
bunx tauri android build --apk --debug --target aarch64 --ci  # debug, installable as is
```

A sideloaded release APK is signed with the church's key, `church-hub-release.jks` on Tibi PC (`%LOCALAPPDATA%\church-hub-signing\`):
```sh
zipalign -f -p 4 app-universal-release-unsigned.apk aligned.apk
apksigner sign --ks church-hub-release.jks --ks-key-alias church-hub --out church-hub-android.apk aligned.apk
```

Every update must be signed with the **same key**, or Android refuses to install it over the old app. Store builds use their own key: see [Releasing to the stores](#releasing-to-the-stores).

To install on a phone: open the APK on the phone and allow installing from that source, or run `adb install church-hub-android.apk`.

### iOS (macOS with Xcode)

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
bun run ios:init                                         # once: generates tauri/gen/apple
bunx tauri ios build --debug --target aarch64-sim --ci   # simulator, no signing (Xcode 27 needs CLI ≥ 2.12.6)
```

Installing on an iPhone needs an Apple Developer account (TestFlight or the App Store): see [Releasing to the stores](#releasing-to-the-stores).

## Releasing to the stores

The store apps are `ro.radiocrestin.churchhub` on both stores, published by Bringes Technology SRL (Apple team `CKFK7S3569`). The ID is permanent once published. The desktop app keeps `com.church-hub`, so its data folder never moves. The phone configs set both (`tauri.ios.conf.json`, `tauri.android.conf.json`).

**Keys stay on the release Mac, never in a checkout or on CI.** The repo is public:
- `~/.church-hub-signing/` (0700) holds the Android upload key `android-upload.jks` and `config.json`. That file holds identifiers only: the Apple team, the App Store Connect key ID and the issuer ID. `bun run mobile:set <name> <value>` sets one of them.
- Passwords are in the macOS Keychain, service `church-hub-signing`. The scripts pass them to the signing tools through the environment and never write them to a file.
- The App Store Connect API key stays in `~/.appstoreconnect/private_keys/AuthKey_<id>.p8`, where `altool` looks for it.
- `.gitignore` refuses key files (`*.jks`, `*.p8`, `*.p12`, `*.mobileprovision`, `keystore.properties`), and the gitleaks hook checks every commit.
- Back up the folder and the Keychain entry to a password manager. Google can replace a lost upload key, but that takes days. A lost Apple key is revoked and made again in App Store Connect.

From `app/`, on the release Mac:

| Step | Command | Result |
|---|---|---|
| Android upload key, once | `bun run mobile:android:key` | `~/.church-hub-signing/android-upload.jks`, password in the Keychain; prints the SHA-256 fingerprint |
| Android release | `bun run mobile:android:release` | `tauri/gen/android/church-hub-<version>.aab`, signed with the upload key, for the Play Console |
| iOS issuer ID, once | `bun run mobile:set ascIssuerId <id>` | It is shown in App Store Connect › Users and Access › Integrations › App Store Connect API |
| iOS release | `bun run mobile:ios:upload` | Signs the app (Xcode's automatic signing with the API key), builds `church-hub.ipa` and sends it to TestFlight |

Each upload needs a new version: the stores take the version from `tauri.conf.json`. Android's version code is `major×1000000 + minor×1000 + patch`.

Google Play: the account is personal, so before the first public release the app needs a closed test with at least 12 testers, opted in for 14 days in a row. Then apply for production access in the Play Console. Play App Signing keeps the app's signing key; our key only uploads.
