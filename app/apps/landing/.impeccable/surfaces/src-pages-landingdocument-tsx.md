---
version: 1
slug: "src-pages-landingdocument-tsx"
primary_target: "src/pages/LandingDocument.tsx"
related_targets: []
---

# Landing page (hub.radiocrestin.ro/)

Scope: the public landing page of Church Hub, Romanian at `/`, English at `/en/`. Visitor mode: Persuade.
Audience: a pastor or volunteer of a Romanian church looking for free presentation software. Job: understand what Church Hub does in seconds, trust it from real screenshots, then download the installer for this exact computer (system and chip), check the code on GitHub, or sign in to the web app.
Proof: real screenshots from a running build (bundled song library and Bibles, demo program), the latest release on the hub (version, date, size, per-system assets), the public repository. No invented testimonials, counts or press.
Constraints: static output, small JS, strict CSP (own scripts + hashed inline), RO + EN strings in the client's i18n files, tokens from DESIGN.md, phones from 360px, both themes follow the system; automatic language by navigator.languages, an explicit choice remembered; crawlers never redirected.
Unattended run (2026-12 redesign, user brief: "wow software startup product, easy to understand, clear call to action to download for the architecture, GitHub button, automatic language"): run by a subagent with no question tool; the dealt lead was built code-led, no image generation.

## Direction contract

THESIS: The page is one Sunday, told in order. The opening scales the app mark up into a blue slab: the real operator window sits on it and the church's black projector slide floats out of it, driven by the visitor's ← → as the operator drives it; the scroll then walks the church day's run-of-show (Saturday's presentation, 9:45 the phone as remote, 10:00 Control room, 10:05 the song nobody planned, 10:10 the stage screen, 10:30 the Bible, 10:45 live translation, the livestream all service, the songs sung after it) beside one sticky room that changes as the hour advances: the hero's dim room with the devices each moment happens on (the computer's window in close-up, the church's screen, a phone, the stage monitor), each showing a real capture whose clock shows the chapter's hour, or the slide the app projects. What the day leaves out is a spec sheet of names and lines. It refuses the split hero and the row of equal feature cards.
OWN-WORLD: The app's graphite tokens (bg-app ground, bg-panel, 1px line, 12–16px radii, Inter set large and tight for display); one committed blue (#0070dd) as two slabs, the product shot and the closing download; black 16:9 slides in Fira Sans 600, the same in both themes; gold only for the gamă, red only for the live outline. No gradients, glows, glass or icon tiles.
STORY: In five seconds: free software that puts songs and the Bible on the church's screen; one button downloads the build for this computer (system and chip, version, size), GitHub one click away. The run-of-show proves it with real screens, the trust block says free / offline / private / open, the FAQ removes doubt, and the blue download slab closes.
FIRST VIEWPORT: Sticky top bar (mark + Church Hub, Features / Get started / Questions, RO·EN switch, GitHub with stars, one grey account button: Sign in, or Open the app once the browser has a church; on phones the mark, that button and the menu). Left-aligned H1 at about 80px over two lines, one sentence of subcopy, the primary "Download for macOS (Apple Silicon)" 52px tall with "Version · size · .dmg" and "Other systems" under it, a quiet "Open the web app" of the same height beside it, then three true facts in one quiet line. The blue slab starts inside the fold: app window, floating black slide with its caption and ← → keycaps. Phones: H1, full-width download, its version line, the full-width web app, the slab below.
FORM: run-of-show, position 3 on the ordered list, seed:d2b333a91e1da1c6
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
