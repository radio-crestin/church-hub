# Store listings for the phone app

What Google Play and the App Store need to list the phone app (`docs/mobile-apps.md`): the texts in Romanian and English, the answers to each store's forms, and how the graphics are made. Keep it in step with the app: a new feature or a new kind of data the phone sends changes these answers.

| | Google Play | App Store |
|---|---|---|
| App ID | `ro.radiocrestin.churchhub` | `ro.radiocrestin.churchhub` |
| Publisher | the Radio Crestin developer account | Bringes Technology SRL |
| Price, availability | free, all countries | free, all countries (see [Before you submit](#before-you-submit)) |
| Primary language | Romanian (`ro`), plus English (`en-US`) | Romanian, plus English (U.S.) |
| Category | Productivity (or Lifestyle) | Productivity, secondary Lifestyle |
| Support URL | https://hub.radiocrestin.ro | https://hub.radiocrestin.ro |
| Marketing URL | https://hub.radiocrestin.ro | https://hub.radiocrestin.ro |
| Privacy policy | https://github.com/radio-crestin/church-hub/blob/main/docs/privacy-policy.md (the landing site's `PRIVACY_URL`) | the same |
| Copyright | | 2026 Bringes Technology SRL |

Every text below is within its store's limit: the counts in brackets are characters, measured on the text as written here.

**File the data forms only once `fix/shell-telemetry-privacy` is in the release.** The answers below describe the app after it: PostHog is opt-in on each device (nothing is sent until that device's user accepts, and Settings > Privacy still stops every device), every report is anonymous (a random device id, `$ip: null`, `$geoip_disable`, no person profiles), and the native shell sends nothing from phones. Before it, the shell reported its start and crashes whatever the setting said, so crash logs and diagnostics would have been required.

## Romanian (primary)

### Name and title

- Play title [29 / 30]: `Church Hub: cântări și Biblia`
- App Store name [10 / 30]: `Church Hub`
- App Store subtitle [30 / 30]: `Cântări și Biblia pe proiector`

### Play short description [72 / 80]

```text
Afișează cântările și Biblia pe ecranul bisericii, direct de pe telefon.
```

### App Store promotional text [161 / 170]

```text
Scanezi codul de pe calculatorul bisericii și schimbi slide-urile cântării de oriunde din sală, chiar și de lângă amvon. Gratuit, fără abonament și fără reclame.
```

### App Store keywords [90 / 100]

Words already in the name or subtitle (Church, Hub, cântări, Biblia, proiector) are indexed anyway and are left out. The list also fits in 100 bytes (97), in case App Store Connect counts the diacritics' two bytes.

```text
proiecție,biserică,versete,slujbă,telecomandă,imnuri,laudă,închinare,predică,biblie,psalmi
```

### Description, both stores [1514 / 4000]

```text
Cu Church Hub pe telefon afișezi cântările și Biblia pe ecranul bisericii de oriunde din sală, chiar și de lângă amvon.

Telefonul se conectează la calculatorul bisericii pe care e instalat Church Hub (gratuit pentru macOS, Windows și Linux). Pe calculator deschizi Setări > Telefoane, iar pe telefon apeși „Scanează codul QR”. Atât: ești conectat.

Ce poți face de pe telefon

• Cântări: cauți în peste 26.000 de cântări în română, cu sau fără diacritice, și vezi gama fiecăreia.
• Slide-uri: afișezi strofa sau refrenul și treci mai departe cu „Următor”. Ce e pe ecran e încadrat cu roșu.
• Biblia: scrii „Ioan 3:16” și afișezi versetul. Poți căuta și după cuvânt, în mai multe traduceri.
• Prezentări: deschizi prezentarea pentru slujbă și o parcurgi pas cu pas, cu gama fiecărei cântări.
• Proiecție: vezi ce e pe ecran acum, mergi înainte sau înapoi și ascunzi ce se afișează.
• Marcaje: ai la îndemână cântările alese pentru slujba de azi.

Și din afara bisericii

Pornește „Acces de oriunde” pe calculator, iar telefonul se conectează prin internet și când nu e în rețeaua Wi-Fi a bisericii.

Gratuit și deschis

Church Hub e gratuit, fără abonament și fără reclame. Codul e public pe GitHub.

Datele rămân ale bisericii

Cântările, prezentările și setările stau pe calculatorul bisericii. Camera e folosită doar ca să scanezi codul de conectare. Datele anonime de utilizare se trimit doar dacă le accepți pe telefon.

Ai nevoie de un calculator cu Church Hub. Îl descarci gratuit de pe hub.radiocrestin.ro.
```

When the phone's first screen offers the demo and the no-account choice (the phone-start and phone-demo work), replace the last paragraph with these two (the description is then 1723 / 4000). The button names are the app's own (`sections.apiUrl.demo.try` and `sections.apiUrl.start.guest.title` in `settings.json`).

```text
Nu ai calculatorul bisericii la îndemână? Apasă „Încearcă demo-ul” și vezi cum merge, într-o biserică demo. Sau alege „Folosește fără cont”: cântările, Biblia și prezentările rămân pe telefon, fără cont și fără calculator.

Aplicația pentru calculator o descarci gratuit de pe hub.radiocrestin.ro.
```

## English

### Name and title

- Play title [27 / 30]: `Church Hub: songs and Bible`
- App Store name [10 / 30]: `Church Hub`
- App Store subtitle [29 / 30]: `Songs and Bible on the screen`

### Play short description [71 / 80]

```text
Put songs and Bible verses on the church screen, right from your phone.
```

### App Store promotional text [157 / 170]

```text
Scan the code on the church computer and move through a song's slides from anywhere in the room, even from the pulpit. Free, with no subscription and no ads.
```

### App Store keywords [97 / 100]

```text
worship,lyrics,projector,presentation,remote,slides,hymns,sermon,verses,praise,romanian,scripture
```

### Description, both stores [1462 / 4000]

```text
With Church Hub on your phone, you put songs and Bible verses on the church screen from anywhere in the room, even from the pulpit.

The phone connects to the church computer running Church Hub (free for macOS, Windows and Linux). On the computer, open Settings > Phones; on the phone, tap "Scan the QR code". That's it: you're connected.

What you can do from your phone

• Songs: search more than 26,000 Romanian songs, with or without diacritics, and see each song's key.
• Slides: show a verse or the chorus and move on with "Next". What is on the screen is outlined in red.
• Bible: type "John 3:16" and show the verse, or search by word, in several translations.
• Presentations: open the plan for the service and go through it step by step, with each song's key.
• Control room: see what is on the screen now, go forward or back, and hide what is shown.
• Bookmarks: keep today's songs at hand.

From outside the church too

Turn on "Access from anywhere" on the computer, and the phone connects over the internet even when it is not on the church's Wi-Fi.

Free and open

Church Hub is free, with no subscription and no ads. Its code is public on GitHub.

The church's data stays the church's

Songs, presentations and settings stay on the church computer. The camera is used only to scan the pairing code. Anonymous usage data is sent only if you accept it on the phone.

You need a computer with Church Hub. Download it for free at hub.radiocrestin.ro.
```

With the demo and the no-account choice, replace the last paragraph with (then 1651 / 4000):

```text
No church computer at hand? Tap "Try the demo" and see how it works in a demo church. Or choose "Use without an account": your songs, Bible and presentations stay on your phone, with no account and no computer.

Download the computer app for free at hub.radiocrestin.ro.
```

## Graphics

`app/apps/client/scripts/store-assets.ts` renders them into `store-assets/<lang>/` at the repo root, which git ignores. It starts a test server on a fresh database (the bundled songs and Bibles, plus the README's demo program, keys and bookmarks: `scripts/screenshot-demo.ts`), takes the real client in the light theme, and stops the server.

```sh
cd app/apps/client
VITE_API_PORT=<port> VITE_SERVER_PORT=<port> bun run build   # the client, for that port
STORE_PORT=<port> bun scripts/store-assets.ts                  # Romanian
STORE_PORT=<port> STORE_LANG=en bun scripts/store-assets.ts    # English
```

It uses `<port>` and the next port (the server's LAN stand-in); the services the server would call point at `<port> + 2`, where nothing listens. In a task worktree, use the worktree's port.

| File | Size | Store |
|---|---|---|
| `google-play/icon-512.png` | 512 × 512, 32-bit | Play app icon: `app/tauri/app-icon-ios.png`, the full square (Play rounds the corners) |
| `google-play/feature-graphic.png` | 1024 × 500 | Play feature graphic: the mark, the name and the tagline on `#111111` |
| `google-play/phone/*.png` | 1080 × 1920 | Play phone screenshots |
| `app-store/iphone-6.9/*.png` | 1320 × 2868 | App Store iPhone 6.9" |
| `app-store/ipad-13/*.png` | 2752 × 2064 | App Store iPad 13", in landscape |

The screenshots, in their listing order (the number in each file name):

1. `1-song-live`: a song with its chorus on the screen, Previous / Next at the bottom.
2. `2-songs`: the song library with keys and bookmarks.
3. `3-control-room`: the control room running the program "Duminică dimineața".
4. `4-bible`: John 3:16 on the screen.
5. `5-program`: the service plan, item by item, with each song's key.

The iPad shots are landscape because the iOS build targets iPad and its wide layout (1376 px) shows the whole app; in portrait (1032 px) the control room runs off the screen. App Store Connect takes either orientation for the 13" iPad. The clock on the slides reads 10:00.

## Google Play forms

### App access

Choose "All or some functionality is restricted", and give these instructions:

> Church Hub is the phone remote for the Church Hub desktop app (free, https://hub.radiocrestin.ro): it connects to the church's computer by scanning a QR code.
> To try it without a church computer, tap "Try the demo" on the first screen (a demo church; nothing you change is kept), or "Use without an account" (the songs and the Bible on the phone itself). Neither needs an account or a sign-in.

This depends on the phone's first screen offering the demo (the phone-start and phone-demo work). Until it lands, a reviewer has nothing to connect to: either wait for it, or keep a test computer running with **Access from anywhere** on during review and give its sign-in link (Settings > Phones on the computer, the link under the QR code), to paste into the app's "Server address" field. Its token signs in to that computer only; make a reviewer account with the Presenter role for it, and delete it after review.

### Ads

No, the app contains no ads.

### Content rating (IARC questionnaire)

- Category: Utility, Productivity, Communication, or Other.
- Violence, fear, sexuality, nudity, language, controlled substances, crude humor, gambling: no.
- Does the app let users interact or exchange content with other users (chat, sharing)? No. The church team shares one library on the church's own computer; there is no chat, profile or public content.
- Does it share the user's location with other users? No.
- Does it let users buy digital goods? No.
- Does it give unrestricted internet access (a web browser)? No. **Uncertain:** the church admin can add custom pages (a web page as a sidebar item); they are fixed links the admin sets, not a browser. Confirm they behave that way on the phone.
- Expected rating: PEGI 3, ESRB Everyone, USK 0, IARC 3+.

### Target audience and content

- Target age: 18 and over (16–17 may be added; never under 13, so the Families policy does not apply).
- Could it unintentionally appeal to children? No.

### Other declarations

- News app: no.
- Government app: no.
- Financial features: "My app doesn't provide any financial features".
- Health: "My app does not have any health features".
- COVID-19 contact tracing or status: no.
- Photo and video permissions: none to declare if the Android manifest asks for no `READ_MEDIA_*` permission. Gallery uploads use the system file picker. **Uncertain:** `app/tauri/gen/android` is generated and not committed; check the built manifest's permissions (expected: `INTERNET`, `CAMERA`).

### Data safety

How the answers are reached:
- **Collected** means sent off the phone to us or to a third party. What the phone sends to the church's own computer (songs, presenting, the Gallery photos you upload) goes to a machine the church runs, not to us, so it is not collected. **Uncertain:** Play's help does not name this case; it is how self-hosted clients usually answer. If Play disagrees, the data sent there would be "App activity: other actions" and "Photos" for app functionality, and the "encrypted in transit" answer becomes no: the church Wi-Fi connection is plain HTTP.
- PostHog (EU cloud) processes the usage data for us, as a service provider: that is not **sharing** in Play's terms. Nothing else is shared.
- The camera's picture never leaves the phone: only the code's text is used.

Data collection and security:
- Does the app collect or share any of the required user data types? Yes.
- Is all of the user data collected by the app encrypted in transit? Yes (HTTPS to PostHog and to the signaling relay).
- Do you provide a way for users to request that their data be deleted? No. The phone creates no account with us, and the usage data is anonymous: nothing ties it to a person to delete it by. It is kept about a year (30 days for screen recordings), then deleted.

Data types collected (all others: not collected):

| Data type | Collected | Shared | Processed ephemerally | Required or optional | Purposes |
|---|---|---|---|---|---|
| App activity: App interactions (pages opened by their route pattern, buttons pressed by their code name, the masked screen recording) | Yes | No | No | Optional | Analytics |
| App info and performance: Crash logs (the error, its type and where in the code) | Yes | No | No | Optional | Analytics |
| App info and performance: Diagnostics (start-up failures, warnings, system and browser engine versions, screen size) | Yes | No | No | Optional | Analytics |
| Device or other IDs (a random id for the device and one for the installation, made by the app) | Yes | No | No | Optional | Analytics |

All four are optional because each device asks its user first and sends nothing until they accept; Settings > Privacy stops them on every device. None is sold.

**Uncertain:** to connect from outside the church's network (Access from anywhere), the phone and the computer swap their connection details (WebRTC offers, which hold network addresses) through our signaling relay, kept 60 seconds. Play has no IP-address data type and they are not used for location, so they are not declared. Mark "Approximate location" if Play's reviewer asks.

When Google sign-in reaches the phone (the no-account mode is the web app's, which signs in with Google for Church Hub Cloud), add Personal info: Email address and Name, collected, not shared, optional, for Account management and App functionality. A deletion link then becomes required, and there is none yet: see [Before you submit](#before-you-submit).

## App Store forms

### App Privacy

- Do you or your third-party partners collect data from this app? Yes.
- Tracking: No. Nothing is combined with other companies' data for advertising, and nothing goes to data brokers.

| Data type | Linked to the user | Used for tracking | Purposes |
|---|---|---|---|
| Usage Data: Product Interaction | No | No | Analytics |
| Diagnostics: Crash Data | No | No | Analytics |
| Diagnostics: Other Diagnostic Data | No | No | Analytics |
| Identifiers: Device ID (random, made by the app) | No | No | Analytics |

Not linked: every report carries only a random id the app made, with no account, name, email or IP address beside it (`person_profiles: 'never'`, `$ip: null`, `$geoip_disable`), and nothing is collected until the device's user accepts. **Uncertain:** Apple counts data tied to a device as linked unless it is de-identified; if App Review reads the persistent random id as such a tie, mark all four as linked. That changes the label, not the app.

With Google sign-in on the phone: Contact Info: Email Address and Name, linked, not tracking, App Functionality.

### Age rating

Every content question: None. Messaging, user-generated content, advertising, gambling, unrestricted web access: No (custom pages: the same uncertainty as on Play). Expected rating: 4+.

### App Review information

- Sign-in required: no.
- Notes, for the reviewer:

> Church Hub is the phone remote for the Church Hub desktop app (free for macOS, Windows and Linux: https://hub.radiocrestin.ro). A church operator scans the QR code the computer shows in Settings > Phones, then runs the service from the phone: songs, Bible verses and the service plan, shown on the church's projector.
> To review it without a church computer, tap "Try the demo" on the first screen: it opens the same app in a demo church, with no account. "Use without an account" also works without a computer: the songs and the Bible stay on the phone.
> The camera is used only to scan that QR code.

The same caveat as Play's App access: this needs the demo on the first screen. Without it, Apple's guidelines 2.1 (app completeness) and 4.2 (minimum functionality) are likely rejections; the fallback is a test computer with Access from anywhere on during review, its sign-in link in the notes, and a short video of the app driving a projector.

### Export compliance

- Does the app use encryption? Yes: HTTPS (TLS), and WebRTC's DTLS for remote access, both from the operating system's own networking and WebView.
- It qualifies for the exemption (standard encryption only, no proprietary algorithms): no export documentation and no French declaration.
- `ITSAppUsesNonExemptEncryption` = `NO` is set in `app/tauri/Info.ios.plist` (`feat/mobile-store-builds`), so App Store Connect does not ask on each upload.

### Content rights

Does the app contain, show or access third-party content? Yes: the song lyrics and Bible translations of the church's library, which the desktop app bundles and the phone shows. **Uncertain:** confirm that the rights to show the bundled library hold for the phone app; the screenshots show the lyrics of "Cât de mare ești Isus" and John 3:16 from the RCCV.

## Before you submit

- **The demo on the first screen** (phone-start, phone-demo): both stores' reviewers need it to get in.
- **`fix/shell-telemetry-privacy` in the release**: the forms above assume it (opt-in per device, anonymous reports, no shell reports from phones).
- **Google sign-in on the phone**, if the no-account mode brings it:
  - Apple 4.8 asks for an equivalent sign-in that limits data to name and email and lets the user hide the email (Sign in with Apple qualifies).
  - Apple 5.1.1(v) asks for account deletion inside the app, and Play asks for a deletion link. `DELETE /backup/account` exists in churchhub-backend, but nothing in the app calls it.
- **China mainland**: the App Store needs an ICP filing number to distribute there; leave it out of "all countries" until there is one.
- **EU trader status** (App Store Connect and Play): Bringes Technology SRL is a trader, so its address, phone and email are shown on the EU listings.
- **Support URL**: Apple wants a page with a way to reach you. The landing site links GitHub issues; a contact email on it would be safer.
- **iPad portrait**: the control room runs off the screen at 1032 px. Apple reviews iPad builds on an iPad.
