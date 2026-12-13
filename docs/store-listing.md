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

**The data answers below describe the app since `fix/shell-telemetry-privacy`** (in `release/2026-12-13`; file them from a build that has it): PostHog is opt-in on each device (nothing is sent until that device's user accepts, and Settings > Privacy still stops every device), every report is anonymous (a random device id, `$ip: null`, `$geoip_disable`, no person profiles), and the native shell sends nothing from phones. Before it, the shell reported its start and crashes whatever the setting said, so crash logs and diagnostics would have been required.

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
proiecție,biserică,versete,slujbă,creștin,imnuri,laudă,închinare,predică,biblie,psalmi,cor
```

### Description, both stores [1749 / 4000]

```text
Church Hub pe telefon funcționează împreună cu aplicația Church Hub de pe calculatorul bisericii. Conectat la calculator, telefonul îți arată cântările, prezentările și Biblia bisericii și ce e acum pe ecran. Afișezi cântările și Biblia pe ecranul bisericii de oriunde din sală, chiar și de lângă amvon.

Church Hub pentru calculator e gratuit și merge pe macOS, Windows și Linux. Pe calculator deschizi Setări > Telefoane, iar pe telefon apeși „Scanează codul QR”. Atât: ești conectat.

Ce poți face de pe telefon

• Cântări: cauți în cântările bisericii, cu sau fără diacritice, și vezi gama fiecăreia. Biserica își importă cântările din fișiere OpenSong în Church Hub de pe calculator, iar biblioteca comună de cântări crește cu timpul.
• Slide-uri: afișezi strofa sau refrenul și treci mai departe cu „Următor”. Ce e pe ecran e încadrat cu roșu.
• Biblia: scrii „Ioan 3:16” și afișezi versetul. Poți căuta și după cuvânt.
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

Once phone-start and phone-demo land, the last paragraph becomes these two: the demo, and read-only browsing with no church connected. „Încearcă demo-ul” and „Răsfoiește cântările și Biblia” are the app's own buttons, on the first screen („Church Hub pe telefon”).

```text
Nu ai calculatorul bisericii la îndemână? Apasă „Încearcă demo-ul” și vezi cum merge, într-o biserică demo. Sau apasă „Răsfoiește cântările și Biblia” ca să citești câteva cântări de probă și Biblia în traducerea Cornilescu din 1928.

Aplicația pentru calculator o descarci gratuit de pe hub.radiocrestin.ro.
```

With sign-in on the phone (Google, Sign in with Apple, a code by email), this line goes after the second paragraph; check it against the app's own buttons:

```text
Sau te conectezi cu Google, cu Apple sau cu un cod primit pe e-mail și îți deschizi bisericile.
```

With both, the description is 2066 / 4000.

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

Words already in the name or subtitle (Church, Hub, songs, Bible, screen) are left out.

```text
worship,lyrics,projector,presentation,psalms,slides,hymns,sermon,verses,praise,romanian,scripture
```

### Description, both stores [1692 / 4000]

```text
Church Hub on the phone works together with the Church Hub app on the church computer. Connected to it, the phone shows the church's songs, presentations and Bible, and what is on the screen now. Put songs and Bible verses on the church screen from anywhere in the room, even from the pulpit.

Church Hub for the computer is free and runs on macOS, Windows and Linux. On the computer, open Settings > Phones; on the phone, tap "Scan the QR code". That's it: you're connected.

What you can do from your phone

• Songs: search the church's own songs, with or without diacritics, and see each song's key. The church imports its songs from OpenSong files into Church Hub on the computer, and the shared song library grows over time.
• Slides: show a verse or the chorus and move on with "Next". What is on the screen is outlined in red.
• Bible: type "John 3:16" and show the verse, or search by word.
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

Once phone-start and phone-demo land, the last paragraph becomes:

```text
No church computer at hand? Tap "Try the demo" and see how it works in a demo church. Or tap "Browse songs and the Bible" to read a few sample songs and the King James Version.

Download the computer app for free at hub.radiocrestin.ro.
```

With sign-in on the phone, after the second paragraph:

```text
Or sign in with Google, Apple or a code sent to your email, and open your churches.
```

With both, the description is 1932 / 4000.

## Graphics

`app/apps/client/scripts/store-assets.ts` renders them into `store-assets/<lang>/` at the repo root, which git ignores, all in the light theme:
- The first five are the real client, paired, on a test server the script starts on a fresh database and stops. The database holds no large library, as a church starts: its default songs and Bibles are removed, eight songs made up for the shots (`scripts/store-songs.ts`, words and titles) come in from OpenSong files, and the public-domain Bible the phone browses is imported, Cornilescu 1928 or the King James Version (downloaded from Radio Crestin's Holy-Bible-XML-Format). Radio Crestin's files name no book and the import names them in English, so Cornilescu 1928 gets the app's Romanian book names first; drop that once the import names them itself. Then a program, keys and bookmarks (`scripts/store-demo.ts`).
- The last two are the phone app with no church computer (`scripts/store-phone.ts`): the phone build (`build:phone`, built by the script), whose public library holds the same made-up songs. Nothing else goes online.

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
| `google-play/feature-graphic.png` | 1024 × 500 | Play feature graphic: the mark, the name and the tagline („Cântările și Biblia pe ecranul bisericii, de pe telefon” / "Songs and the Bible on the church screen, from your phone") on `#111111` |
| `google-play/phone/*.png` | 1080 × 1920 | Play phone screenshots |
| `app-store/iphone-6.9/*.png` | 1320 × 2868 | App Store iPhone 6.9" |
| `app-store/ipad-13/*.png` | 2752 × 2064 | App Store iPad 13", in landscape |

The screenshots, in their listing order (the number in each file name):

1. `1-song-live`: a song with its chorus on the screen, Previous / Next at the bottom.
2. `2-songs`: the song library, eight songs, with keys and bookmarks.
3. `3-control-room`: the control room running the program („Duminică dimineața” / "Sunday morning").
4. `4-bible`: John 3:16, found by its words, on the screen, from Cornilescu 1928 / the KJV.
5. `5-program`: the service plan, item by item, with each song's key.
6. `6-browse`: with no church computer, „Răsfoiește cântările și Biblia” / "Browse songs and the Bible": the songs, read only.
7. `7-first-screen`: the first screen, „Church Hub pe telefon” / "Church Hub on your phone": connecting to the church computer, browsing, and „Încearcă demo-ul” / "Try the demo".

The iPad shots are landscape because the iOS build targets iPad and its wide layout (1376 px) shows the whole app; in portrait (1032 px) the control room runs off the screen. App Store Connect takes either orientation for the 13" iPad. The clock on the slides reads 10:00.

## Google Play forms

### App access

Choose "All or some functionality is restricted", and give these instructions:

> Church Hub on the phone works together with the Church Hub desktop app on the church computer (free, https://hub.radiocrestin.ro). It connects by scanning a QR code the computer shows; connected, the phone shows the desktop app's content: the church's songs, presentations and Bible, and what is on the screen now.
> The app ships no song library of its own. Each church imports its own songs into Church Hub on its computer, from OpenSong files ("Import songs", in the Songs settings), and adds its own Bibles there.
> Without a church computer, tap "Browse songs and the Bible" on the first screen: it shows read-only content from the public Church Hub instance. For now that is a few sample songs, there only to try the app, and one public-domain Bible: Cornilescu 1928 in Romanian, the King James Version in English.
> "Try the demo" on the first screen shows the same sample content in a demo church, so you can try putting songs on the screen without a church computer. Nothing you change there is kept.
> Neither needs an account.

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

Sign-in (Google, Sign in with Apple, or a code sent by email) opens the churches of your account, and the app can delete the account. On the Play build that carries it, add these rows and change the deletion answer:

| Data type | Collected | Shared | Processed ephemerally | Required or optional | Purposes |
|---|---|---|---|---|---|
| Personal info: Name | Yes | No | No | Optional | Account management, App functionality |
| Personal info: Email address | Yes | No | No | Optional | Account management, App functionality |
| Personal info: User IDs (the account's id) | Yes | No | No | Optional | Account management, App functionality |

- Optional: the app works without signing in (connecting by QR code, the demo, browsing).
- Do you provide a way for users to request that their data be deleted? Yes: in the app, and at https://hub.radiocrestin.ro/account, the web link Play asks for besides it. It leads to Settings › Church Hub Cloud › „Șterge contul” / "Delete account" in the web app.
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

- Sign-in required: no (the demo covers every feature).
- Notes, for the reviewer:

> Church Hub on the phone works together with the Church Hub desktop app on the church computer (free for macOS, Windows and Linux: https://hub.radiocrestin.ro). A church operator scans the QR code the computer shows in Settings > Phones; connected, the phone shows the desktop app's content (the church's songs, presentations and Bible, and what is on the screen now) and puts songs and Bible verses on the church's screen.
> The app ships no song library of its own. Each church imports its own songs into Church Hub on its computer, from OpenSong files ("Import songs", in the Songs settings), and adds its own Bibles there.
> Without a church computer, tap "Browse songs and the Bible" on the first screen: it shows read-only content from the public Church Hub instance. For now that is a few sample songs, there only to try the app, and one public-domain Bible: Cornilescu 1928 in Romanian, the King James Version in English.
> "Try the demo" on the first screen shows the same sample content in a demo church, so you can try putting songs on the screen without a church computer. Nothing you change there is kept.
> Neither needs an account.
> The camera is used only to scan that QR code.

In the build that brings sign-in (not before), add to the notes:

> Signing in (Google, Apple, or a code sent by email) is optional and opens the churches of your account. The account can be deleted in the app at <the phone path, from apple-sign-in's phone screens>, and on the web at Settings › Church Hub Cloud › "Delete account" (https://hub.radiocrestin.ro/account leads there). Deleting it removes the account; the church's data stays with the church.

The same caveat as Play's App access: this needs the demo on the first screen. Without it, Apple's guidelines 2.1 (app completeness) and 4.2 (minimum functionality) are likely rejections; the fallback is a test computer with Access from anywhere on during review, its sign-in link in the notes, and a short video of the app driving a projector.

### Export compliance

- Does the app use encryption? Yes: HTTPS (TLS), and WebRTC's DTLS for Access from anywhere, both from the operating system's own networking and WebView.
- It qualifies for the exemption (standard encryption only, no proprietary algorithms): no export documentation and no French declaration.
- `ITSAppUsesNonExemptEncryption` = `NO` is set in `app/tauri/Info.ios.plist` (`feat/mobile-store-builds`), so App Store Connect does not ask on each upload.

### Content rights

- Does the app contain, show or access third-party content? Yes, it accesses content; it contains none. The apps ship no lyrics or Bible texts; the demo shows what the public instance serves.
- What it accesses:
  - each church's own songs (imported from OpenSong files), Bibles, presentations and media, on the church's computer;
  - from the public Church Hub instance (Radio Crestin's backend): a few sample songs, there only to try the app, and one public-domain Bible: Cornilescu 1928 in Romanian and the King James Version in English, from Radio Crestin's Holy-Bible-XML-Format (v1.0.1), which marks both "Public Domain".
- Do you have the necessary rights? Yes: each church answers for what it imports, the Bible is in the public domain, and the sample songs are Radio Crestin's to show.

## Before you submit

The order:
1. **Both stores** ship a build with `fix/shell-telemetry-privacy` (in the release: opt-in per device, anonymous reports, no shell reports from phones, which the forms assume) and the demo on the first screen (phone-start, phone-demo), which both stores' reviewers need to get in.
2. **Google Play goes first**, with or without sign-in. If its build carries sign-in, file the sign-in rows and the deletion link (https://hub.radiocrestin.ro/account) with it.
3. **The App Store goes with sign-in**: Google and Sign in with Apple, plus account deletion in the app. The phone signs in with Google, so Apple 4.8 asks for an equivalent private sign-in, and 5.1.1(v) for deletion inside the app. File the sign-in rows of App Privacy with it, and put where to delete the account in the review notes.

Also:
- **The deletion link** (Play, once sign-in is on the phone): https://hub.radiocrestin.ro/account must let a signed-in person delete their account before the form points to it.
- **The privacy policy's phone section** (`docs/privacy-policy.md`), once browsing and sign-in land: what the phone reads from Radio Crestin's backend when no church is connected, what signing in sends (name, email, the account's id), and how deleting the account works.
- **China mainland** stays out of the App Store's countries until there is an ICP filing number.
- **EU trader status** (App Store Connect and Play): Bringes Technology SRL is a trader, so its address, phone and email are shown on the EU listings.
- **Support URL**: Apple wants a page with a way to reach you. The landing site links GitHub issues; a contact email on it would be safer.
- **iPad portrait**: the control room runs off the screen at 1032 px. Apple reviews iPad builds on an iPad.

## Later

When the backend starts distributing default songs to churches, revisit:
- the content-rights answer (what the public instance serves, and whose rights);
- the descriptions' line on the shared library, and the browse line;
- both stores' review notes, which state today's content only: the sample songs, the public-domain Bible, and each church importing its own songs from OpenSong files.
