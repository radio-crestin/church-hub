# Product

What Church Hub is, who uses it and what it may truthfully claim: the product record design work starts from.
Open it before designing a new surface (a page, a screen, the landing page) or writing copy that makes claims about the app. The visual rules are in `DESIGN.md`.

<!-- impeccable:product-schema 1 -->

*Written from the repository and the landing-page brief (2026-12), not from an interview: facts marked (inferred) still wait for the owner's confirmation.*

## Platform

web

## Users

- **The operator:** a volunteer at a Romanian evangelical church who runs the projector during the service, often in a dim room, from the church PC. Job: put the right song verse or Bible passage on the screens at the right moment, without mistakes the congregation sees.
- **The worship leader and musicians:** prepare the program before Sunday, check each song's key (gamă).
- **The church's media team:** run the YouTube live stream through OBS, and the live translation for listeners.
- **Visitors to the landing page:** a pastor or volunteer looking for free presentation software for their church (inferred).

## Product Purpose

A free, open-source presentation and worship app for churches: songs, Bible, service programs, projector and stage screens, YouTube live stream with OBS, live translation, phones as remote controls and cloud sync, in one desktop app for macOS, Windows and Linux. Success is a service where the operator never fights the software.

## Positioning

Built in and for Romanian churches: Romanian first (the bundled library of 26,000+ songs, Romanian Bibles, diacritics, gamă), and free and open source on GitHub (radio-crestin/church-hub), published by the radio-crestin GitHub organisation (made by the Radio Creștin team: inferred).

## Operating Context

The church PC runs the desktop app (a Tauri shell with a local server); the projector, stage and livestream outputs are its screens. Phones on the church Wi-Fi (or paired over the internet) sign in by scanning a code and drive the slides. Church Hub Cloud (optional, a Google sign-in) syncs songs and programs between computers and phones and backs them up; the web app opens a church's library in a browser.

## Capabilities and Constraints

- Works offline: the library, the Bible and the presentation run on the church PC with no internet. Cloud sync, the live stream and live translation need the internet.
- Saved passwords, API keys and sign-ins stay on the computer, encrypted; they are never synced to the cloud (`syncedTables.ts`, `docs/secrets-at-rest.md`).
- Live translation uses the church's own OpenAI or Gemini API key.
- Releases are built on GitHub and downloaded from the hub's own copies (`https://hub.radiocrestin.ro/cdn/releases/`); assets are named by version (`church-hub-macos-arm64-v-<x.y.z>.dmg`, `…-macos-x64-…dmg`, `…-windows-x64-….exe`, `…-linux-x64-….AppImage`), each installer also without its version (`church-hub-macos-arm64.dmg`, `church-hub-macos-x64.dmg`, `church-hub-windows-x64.exe`), which the README links under `/cdn/releases/latest/`.
- Every user-facing string is in English and Romanian.

## Brand Commitments

- The name "Church Hub" and the app mark (a blue `#0070dd` rounded square with a white open book).
- Romanian with correct diacritics (ș ț with a comma below), short, natural church wording.
- Quiet, near-monochrome, Framer-like look (`DESIGN.md`).

## Evidence on Hand

- The app itself: real screenshots taken from a running build with the bundled song library and Bibles (`app/apps/client/scripts/readme-screenshots.ts`).
- The public GitHub repository and its releases.
- No testimonials, church counts, download counts or press exist: never invent them.

## Product Principles

1. Nothing the congregation sees may go wrong: calm, predictable, keyboard-first.
2. Free and open: no paywall, no account needed to present.
3. The church's data is the church's: it works offline and its secrets never leave the PC.
4. Romanian first, English as an equal.

## Accessibility & Inclusion

WCAG AA contrast in both themes (4.5:1 text, 3:1 icons and outlines), keyboard use everywhere, readable in a dim room.
