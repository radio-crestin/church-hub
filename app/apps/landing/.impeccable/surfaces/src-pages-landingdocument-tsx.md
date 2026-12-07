---
version: 1
slug: "src-pages-landingdocument-tsx"
primary_target: "src/pages/LandingDocument.tsx"
related_targets: []
---

# Landing page (hub.radiocrestin.ro/)

Scope: the public landing page of Church Hub, Romanian at `/`, English at `/en/`. Visitor mode: Persuade.
Audience: a pastor or volunteer of a Romanian church looking for free presentation software. Job: understand what Church Hub does, trust it from real screenshots, then download it for their OS, sign in to the web app, or check the code on GitHub.
Proof: real screenshots from a running build (bundled song library and Bibles, demo program), the latest GitHub release (version, date, per-OS assets). No invented testimonials, counts or press.
Constraints: static output, tiny JS, no layout shift; RO + EN strings in the client's i18n files; tokens from DESIGN.md; works on phones; both themes follow the system.
Unattended run: the three dealt structures were not shown to the user; the dealt lead was built (code-led, no image generation used).

## Direction contract

THESIS: The first viewport is the projector: a black 16:9 slide at hero scale that the visitor drives with Next/Previous (and the arrow keys) exactly as the operator does, cycling the title slide (the H1), a song chorus, John 3:16 and an announcement. It refuses the split hero (copy beside a device mockup, a badge row under it).

OWN-WORLD: The app's graphite world: bg-app ground, bg-panel panels with 1px line borders, 12px radii, Inter; one blue primary (Download). The slide is pure black with Fira Sans 600 white text, the same in both themes. Red only as the live outline linking the slide on screen to its row in the operator screenshot; gold only for the gamă. No gradients, glows, icon tiles.

STORY: In seconds the visitor knows it is a free app that puts songs, the Bible and the program on the church's screens; the operator screenshot under the slide proves it is real software; they download for their detected OS, or sign in, or open GitHub.

FIRST VIEWPORT: Top bar (mark + Church Hub, section nav, RO/EN switch, GitHub, Conectează-te; on phones the section nav drops and GitHub is its icon). Under it the black slide at full content width (as tall as the viewport allows), its first slide carrying the H1 and one line of subcopy in Fira Sans, with its operator strip below: slide caption (type, title, gamă, "Slide 2 din 4"), Previous / Next keycap buttons, and the blue "Descarcă pentru macOS" with version and date beside it. On phones: the slide, then the strip with Previous / Next and a full-width Download.

FORM: projector-and-operator, position 3 on the ordered list, seed: none (unavailable)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
