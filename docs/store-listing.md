# Store listings for the phone app

What Google Play and the App Store need to list the phone app (`docs/mobile-apps.md`): the texts in Romanian and English, the answers to each store's forms, and how the graphics are made. Keep it in step with the app: a new feature or a new kind of data the phone sends changes these answers.

| | Google Play | App Store |
|---|---|---|
| App ID | `ro.radiocrestin.churchhub` | `ro.radiocrestin.churchhub` |
| Publisher | the Radio Crestin developer account | Bringes Technology SRL |
| Price, availability | free, all countries | free, all countries except China mainland (until there is an ICP filing) |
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

The name leads with the remote; the subtitle says what it puts on the screen.

- Play title [23 / 30]: `Church Hub: telecomandă`
- App Store name [23 / 30]: `Church Hub: telecomandă`
- App Store subtitle [30 / 30]: `Cântări și Biblia pe proiector`

### Play short description [80 / 80]

```text
Telecomandă pentru Church Hub: cântări și versete pe ecran, de oriunde din sală.
```

### App Store promotional text [165 / 170]

```text
Telecomanda pentru calculatorul bisericii: scanezi codul din Church Hub și schimbi slide-urile de oriunde din sală, chiar și de lângă amvon. Gratuit și fără reclame.
```

### App Store keywords [91 / 100]

„Telecomandă” is in the name, so it is indexed already; `telecomanda` comes first anyway, for searches typed without the diacritic. Words of the subtitle (cântări, Biblia, proiector) are left out. The list also fits in 100 bytes (97), in case App Store Connect counts the diacritics' two bytes.

```text
telecomanda,control,proiecție,biserică,versete,slujbă,imnuri,laudă,închinare,predică,biblie
```

### Description, both stores [1551 / 4000]

```text
Telefonul tău devine telecomanda pentru Church Hub de pe calculatorul bisericii: afișezi cântările și Biblia pe ecran de oriunde din sală, chiar și de lângă amvon.

Pe calculator deschizi Setări > Telefoane, iar pe telefon apeși „Scanează codul QR”. Atât: ești conectat. Church Hub pentru calculator e gratuit, pe macOS, Windows și Linux.

Ce poți face de pe telefon

• Slide-uri: afișezi strofa sau refrenul și treci mai departe cu „Următor”. Ce e pe ecran e încadrat cu roșu.
• Proiecție: vezi ce e pe ecran acum, mergi înainte sau înapoi și ascunzi ce se afișează.
• Cântări: cauți în cântările bisericii și în biblioteca comună de peste 26.000 de cântări în română, cu sau fără diacritice, și vezi gama fiecăreia.
• Biblia: scrii „Ioan 3:16” și afișezi versetul. Poți căuta și după cuvânt, în mai multe traduceri.
• Prezentări: deschizi prezentarea pentru slujbă și o parcurgi pas cu pas, cu gama fiecărei cântări.
• Marcaje: ai la îndemână cântările alese pentru slujba de azi.

Și din afara bisericii

Pornește „Acces de oriunde” pe calculator, iar telefonul se conectează prin internet și când nu e în rețeaua Wi-Fi a bisericii.

Gratuit și deschis

Church Hub e gratuit, fără abonament și fără reclame. Codul e public pe GitHub.

Datele rămân ale bisericii

Cântările, prezentările și setările stau pe calculatorul bisericii. Camera e folosită doar ca să scanezi codul de conectare. Datele anonime de utilizare se trimit doar dacă le accepți pe telefon.

Ai nevoie de un calculator cu Church Hub. Îl descarci gratuit de pe hub.radiocrestin.ro.
```

Once phone-start and phone-demo land, the last paragraph becomes these two: the demo, and read-only browsing with no church connected. „Încearcă demo-ul” is the app's own button (`sections.apiUrl.demo.try`); take the browsing wording from phone-start's branch once it reports.

```text
Nu ai calculatorul bisericii la îndemână? Apasă „Încearcă demo-ul” și vezi cum merge, într-o biserică demo. Fără o biserică conectată, poți răsfoi cântările și Biblia.

Aplicația pentru calculator o descarci gratuit de pe hub.radiocrestin.ro.
```

With sign-in on the phone (Google and Sign in with Apple), this line goes after the second paragraph; check it against the app's own buttons:

```text
Sau te conectezi cu Google ori cu Apple și îți deschizi bisericile.
```

With both, the description is 1774 / 4000.

## English

### Name and title

- Play title [26 / 30]: `Church Hub: remote control`
- App Store name [26 / 30]: `Church Hub: remote control`
- App Store subtitle [29 / 30]: `Songs and Bible on the screen`

### Play short description [74 / 80]

```text
A remote for Church Hub: put songs and verses on the screen from anywhere.
```

### App Store promotional text [160 / 170]

```text
The remote for your church computer: scan the code in Church Hub and move through the slides from anywhere in the room, even from the pulpit. Free, with no ads.
```

### App Store keywords [88 / 100]

"Remote control" is in the name and indexed already; `clicker` leads the list as its other name. Words of the subtitle (songs, Bible, screen) are left out.

```text
clicker,worship,lyrics,projector,presentation,slides,hymns,sermon,verses,praise,romanian
```

### Description, both stores [1507 / 4000]

```text
Your phone becomes the remote for Church Hub on the church computer: put songs and Bible verses on the screen from anywhere in the room, even from the pulpit.

On the computer, open Settings > Phones; on the phone, tap "Scan the QR code". That's it: you're connected. Church Hub for the computer is free, for macOS, Windows and Linux.

What you can do from your phone

• Slides: show a verse or the chorus and move on with "Next". What is on the screen is outlined in red.
• Control room: see what is on the screen now, go forward or back, and hide what is shown.
• Songs: search the church's own songs and the shared library of more than 26,000 Romanian songs, with or without diacritics, and see each song's key.
• Bible: type "John 3:16" and show the verse, or search by word, in several translations.
• Presentations: open the plan for the service and go through it step by step, with each song's key.
• Bookmarks: keep today's songs at hand.

From outside the church too

Turn on "Access from anywhere" on the computer, and the phone connects over the internet even when it is not on the church's Wi-Fi.

Free and open

Church Hub is free, with no subscription and no ads. Its code is public on GitHub.

The church's data stays the church's

Songs, presentations and settings stay on the church computer. The camera is used only to scan the pairing code. Anonymous usage data is sent only if you accept it on the phone.

You need a computer with Church Hub. Download it for free at hub.radiocrestin.ro.
```

Once phone-start and phone-demo land, the last paragraph becomes:

```text
No church computer at hand? Tap "Try the demo" and see how it works in a demo church. With no church connected, you can browse the songs and the Bible.

Download the computer app for free at hub.radiocrestin.ro.
```

With sign-in on the phone, after the second paragraph:

```text
Or sign in with Google or Apple and open your churches.
```

With both, the description is 1694 / 4000.

## Graphics

`app/apps/client/scripts/store-assets.ts` renders them into `store-assets/<lang>/` at the repo root, which git ignores. It starts a test server on a fresh database (its song library and Bibles, plus the README's demo program, keys and bookmarks: `scripts/screenshot-demo.ts`), takes the real client in the light theme, and stops the server.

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
| `google-play/feature-graphic.png` | 1024 × 500 | Play feature graphic: the mark, the name and the tagline („Telecomanda pentru ecranul bisericii” / "The remote for the church screen") on `#111111` |
| `google-play/phone/*.png` | 1080 × 1920 | Play phone screenshots |
| `app-store/iphone-6.9/*.png` | 1320 × 2868 | App Store iPhone 6.9" |
| `app-store/ipad-13/*.png` | 2752 × 2064 | App Store iPad 13", in landscape |

The screenshots, in their listing order (the number in each file name):

1. `1-song-live`: a song with its chorus on the screen, Previous / Next at the bottom.
2. `2-songs`: the song library with keys and bookmarks.
3. `3-control-room`: the control room running the program "Duminică dimineața".
4. `4-bible`: John 3:16 on the screen.
5. `5-program`: the service plan, item by item, with each song's key.

Re-render once phone-demo and phone-start land (not before):
- The feature graphic, for its remote-control tagline (already in the script; the PNGs in `store-assets/` still show the old one).
- A remote-control shot first: the phone driving the screen, with Previous / Next at hand (today's `1-song-live` comes closest; use phone-demo's own remote view if it brings one).
- A browse shot: the songs or the Bible read-only, with no church connected.
- The first screen ("Încearcă demo-ul" and connecting to a church), if it reads well on its own.
- Each needs a scene in `SCENES` in `store-assets.ts`; the browse and first-screen shots open the app with no church connected.

The iPad shots are landscape because the iOS build targets iPad and its wide layout (1376 px) shows the whole app; in portrait (1032 px) the control room runs off the screen. App Store Connect takes either orientation for the 13" iPad. The clock on the slides reads 10:00.

## Google Play forms

### App access

Choose "All or some functionality is restricted", and give these instructions:

> Church Hub is the phone remote for the Church Hub desktop app (free, https://hub.radiocrestin.ro): it connects to the church's computer by scanning a QR code.
> To try it without a church computer, tap "Try the demo" on the first screen: a demo church, where nothing you change is kept. With no church connected, you can also browse the songs and the Bible. Neither needs an account or a sign-in.

This depends on the phone's first screen offering the demo (the phone-start and phone-demo work). Until it lands, a reviewer has nothing to connect to: either wait for it, or keep a test computer running with **Access from anywhere** on during review and give its sign-in link (Settings > Phones on the computer, the link under the QR code), to paste into the app's "Server address" field. Its token signs in to that computer only; make a reviewer account with the Presenter role for it, and delete it after review.

### Ads

No, the app contains no ads.

### Content rating (IARC questionnaire)

- Category: Utility, Productivity, Communication, or Other.
- Violence, fear, sexuality, nudity, language, controlled substances, crude humor, gambling: no.
- Does the app let users interact or exchange content with other users (chat, sharing)? No. The church team shares one library on the church's own computer; there is no chat, profile or public content.
- Does it share the user's location with other users? No.
- Does it let users buy digital goods? No.
- Does it give unrestricted internet access (a web browser)? No. The church admin can add custom pages (a web page as a sidebar item), but they are fixed links the admin sets, not a browser.
- Expected rating: PEGI 3, ESRB Everyone, USK 0, IARC 3+.

### Target audience and content

- Target age: 18 and over. Nothing under 13, so the Families policy does not apply.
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
- **Collected** means sent off the phone to us or to a third party. What the phone sends to the church's own computer (songs, presenting, the Gallery photos you upload) goes to a machine the church runs, not to us, so it is not collected (the usual answer for self-hosted clients).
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

Not declared: to connect from outside the church's network (Access from anywhere), the phone and the computer swap their connection details (WebRTC offers, which hold network addresses) through our signaling relay, kept 60 seconds. Play has no IP-address data type, and they are not used for location.

#### When sign-in reaches the phone

Sign-in (Google, and Sign in with Apple) opens the churches of your account, and the app can delete the account. On the Play build that carries it, add these rows and change the deletion answer:

| Data type | Collected | Shared | Processed ephemerally | Required or optional | Purposes |
|---|---|---|---|---|---|
| Personal info: Name | Yes | No | No | Optional | Account management, App functionality |
| Personal info: Email address | Yes | No | No | Optional | Account management, App functionality |
| Personal info: User IDs (the account's id) | Yes | No | No | Optional | Account management, App functionality |

- Optional: the app works without signing in (connecting by QR code, the demo, browsing).
- Do you provide a way for users to request that their data be deleted? Yes: in the app, and at a web link Play asks for besides it. That page does not exist yet: it needs a URL (on hub.radiocrestin.ro) where a signed-in person can delete their account, or ask to.
- What deleting removes: the account (its name, email, id and sign-ins). The church's songs, presentations and settings stay: they belong to the church, not to the person. Say so in the form's note on retained data.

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

Not linked: every report carries only a random id the app made, with no account, name, email or IP address beside it (`person_profiles: 'never'`, `$ip: null`, `$geoip_disable`), and nothing is collected until the device's user accepts.

With sign-in on the phone, add (all linked to the user, none used for tracking):

| Data type | Linked to the user | Used for tracking | Purposes |
|---|---|---|---|
| Contact Info: Name | Yes | No | App Functionality |
| Contact Info: Email Address | Yes | No | App Functionality |
| Identifiers: User ID (the account's id) | Yes | No | App Functionality |

With Sign in with Apple, the email may be Apple's private relay address; it is still declared.

### Age rating

Every content question: None. Messaging, user-generated content, advertising, gambling, unrestricted web access: No (custom pages are fixed links the admin sets). Expected rating: 4+.

### App Review information

- Sign-in required: no (sign-in is optional; the demo covers every feature).
- Notes, for the reviewer:

> Church Hub is the phone remote for the Church Hub desktop app (free for macOS, Windows and Linux: https://hub.radiocrestin.ro). A church operator scans the QR code the computer shows in Settings > Phones, then runs the service from the phone: songs, Bible verses and the service plan, shown on the church's projector.
> To review it without a church computer, tap "Try the demo" on the first screen: it opens the same app in a demo church, with no account. With no church connected, the songs and the Bible can also be browsed.
> Signing in (Google or Apple) is optional and opens the churches of your account; the account can be deleted in the app at <the path in the app, once built>. Deleting it removes the account; the church's data stays with the church.
> The camera is used only to scan that QR code.

The same caveat as Play's App access: this needs the demo on the first screen. Without it, Apple's guidelines 2.1 (app completeness) and 4.2 (minimum functionality) are likely rejections; the fallback is a test computer with Access from anywhere on during review, its sign-in link in the notes, and a short video of the app driving a projector.

### Export compliance

- Does the app use encryption? Yes: HTTPS (TLS), and WebRTC's DTLS for remote access, both from the operating system's own networking and WebView.
- It qualifies for the exemption (standard encryption only, no proprietary algorithms): no export documentation and no French declaration.
- `ITSAppUsesNonExemptEncryption` = `NO` is set in `app/tauri/Info.ios.plist` (`feat/mobile-store-builds`), so App Store Connect does not ask on each upload.

### Content rights

- Does the app contain, show or access third-party content? Yes, it accesses content; it contains none. The apps ship no lyrics or Bible texts, and neither does the demo.
- What it accesses:
  - each church's own songs, presentations and media, which the church uploads or creates;
  - the shared library of songs and Bible translations, which Radio Crestin's backend serves at runtime.
- Do you have the necessary rights? Yes: each church answers for what it adds, and the shared library is Radio Crestin's, served by its own backend.

## Before you submit

The order:
1. **Both stores** wait for `fix/shell-telemetry-privacy` (the forms assume opt-in per device, anonymous reports, no shell reports from phones) and for the demo on the first screen (phone-start, phone-demo), which both stores' reviewers need to get in.
2. **Google Play goes first**, with or without sign-in. If its build carries sign-in, file the sign-in rows and the deletion web link with it.
3. **The App Store goes with sign-in**: Google and Sign in with Apple, plus account deletion in the app. The phone signs in with Google, so Apple 4.8 asks for an equivalent private sign-in, and 5.1.1(v) for deletion inside the app. File the sign-in rows of App Privacy with it, and put where to delete the account in the review notes.

Also:
- **The deletion web link** (Play, once sign-in is on the phone): a page on hub.radiocrestin.ro to delete the account, or ask to.
- **The privacy policy's phone section** (`docs/privacy-policy.md`), once browsing and sign-in land: what the phone reads from Radio Crestin's backend when no church is connected, what signing in sends (name, email, the account's id), and how deleting the account works.
- **China mainland** stays out of the App Store's countries until there is an ICP filing number.
- **EU trader status** (App Store Connect and Play): Bringes Technology SRL is a trader, so its address, phone and email are shown on the EU listings.
- **Support URL**: Apple wants a page with a way to reach you. The landing site links GitHub issues; a contact email on it would be safer.
- **iPad portrait**: the control room runs off the screen at 1032 px. Apple reviews iPad builds on an iPad.
