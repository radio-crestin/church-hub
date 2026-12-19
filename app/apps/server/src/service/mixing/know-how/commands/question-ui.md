---
description: Show the person what words can't, in their Church Hub chat - where and how to place a mic (drawn from the top and the side), a stage layout, an EQ curve, a level target, a before/after table, choice cards, a slider, a checklist, or your own small React + Tailwind component - as a question (ask_user's `ui`) or an explanation (show_ui). Load before you explain mic placement, ask for a number or a spot on the stage, or draw anything in the chat.
argument-hint: "[what to show or ask, e.g. 'where to put the kick mic']"
---

# Components in the chat

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Two tools draw a component in the person's Church Hub chat:
- `ask_user` with `ui`: a question. Choice cards, a number, a checklist, a stage with `pick` and your own component answer it themselves, so they need no `options`; the others only show, so give 2–4 options with them. The person's answer comes as their next message ("Answer to "…": 6 dB"). End your turn after asking.
- `show_ui`: an explanation, with `text` above it. It asks nothing.

Outside a Church Hub chat both tell you so (`asked: false`, `shown: false`): say it in words instead. Prefer a predefined component; write your own only when none fits.

## Predefined components

Mic placement: one mic on one source, drawn from the top (distance, angle off the source's axis, offset sideways) and from the side (height, tilt), with the mic's pickup pattern.
```json
{ "type": "mic-placement", "source": "guitar-cab", "label": "Guitar amp",
  "mic": { "model": "SM57", "type": "dynamic", "pattern": "cardioid" },
  "distanceCm": 3, "offAxisDeg": 15, "offsetCm": 4, "aimAt": "Between the cone's centre and its edge",
  "note": "Further off the centre for less fizz." }
```
`source`: vocal, speech, pulpit, choir, acoustic-guitar, guitar-cab, bass-cab, kick, snare, tom, hi-hat, overheads, piano, organ, keyboard-amp, strings, brass, woodwind. `mic.type`: dynamic, small-condenser, large-condenser, ribbon, lavalier, headset, boundary, shotgun; `pattern`: cardioid, supercardioid, hypercardioid, omni, figure-8, shotgun. `offAxisDeg` −90…90 (0 = straight on), `offsetCm` sideways from the source's centre, `heightCm` and `sourceHeightCm` above the floor, `tiltDeg` up (+) or down (−).

Stage: who and what stands where, in metres from the stage's left (`x`) and front edge (`y`). With `pick: true` the person taps a spot, and that is the answer.
```json
{ "type": "stage-position", "widthM": 8, "depthM": 5, "pick": true,
  "items": [ { "label": "Pulpit", "kind": "pulpit", "x": 4, "y": 1 },
             { "label": "Main L", "kind": "main-speaker", "x": 0.5, "y": 0, "highlight": true } ] }
```
Kinds: mic, singer, speaker, pulpit, choir, instrument, wedge, main-speaker, camera, other. `facingDeg`: 0 faces the audience, 90 stage right; `highlight` marks the one you mean.

EQ curve: the bands as the console has them (`f` Hz, `g` dB, `q`; `type` peq, lowshelf, highshelf, highpass, lowpass), with `before` to compare.
```json
{ "type": "eq-curve", "label": "Lead vocal", "before": [{ "f": 300, "g": 0, "q": 1 }],
  "bands": [{ "type": "highpass", "f": 100, "q": 0.7 }, { "f": 300, "g": -3, "q": 1.4 }, { "type": "highshelf", "f": 8000, "g": 2 }] }
```

Level target: where a level should sit, and where it is now.
```json
{ "type": "level-target", "label": "Main peaks", "unit": "dBFS", "value": -3, "min": -12, "max": -6 }
```
`unit`: dBFS, dB, dB SPL, LUFS; `scaleMin`/`scaleMax` set the scale (−60…0 by default).

Before/after: what you changed, as a table.
```json
{ "type": "before-after", "rows": [{ "name": "HPF", "before": "Off", "after": "100 Hz" }, { "name": "Gain", "before": "+42 dB", "after": "+36 dB" }] }
```

Choice cards: 2–6 bigger options than ask_user's, each with up to 4 `details`; `recommended` marks the best.
```json
{ "type": "choice-cards", "cards": [
  { "label": "Lower the wedge", "description": "Quickest", "details": ["−3 dB on bus 1"], "recommended": true },
  { "label": "Notch 2.5 kHz", "description": "Keeps the level", "details": ["−6 dB, Q 8 on bus 1"] } ] }
```

Number: a slider and a box. The answer is the number with its unit.
```json
{ "type": "number", "label": "How loud should the band be?", "min": 80, "max": 100, "step": 1, "value": 92, "unit": "dB SPL" }
```

Checklist: steps the person ticks; the answer says which are done.
```json
{ "type": "checklist", "items": [{ "label": "Phantom power off on ch 5" }, { "label": "Ribbon mic plugged in", "detail": "Then turn 48V back on only for the condensers" }] }
```

## Your own component

When nothing above fits, write one React component in TSX:
```json
{ "type": "custom", "title": "Choir mic spacing", "data": { "mics": 3 },
  "tsx": "import { useState } from 'react'\nexport default function App({ data }) {\n  const [gap, setGap] = useState(1.5)\n  return (\n    <div className=\"flex flex-col gap-3 p-1\">\n      <p className=\"text-sm text-fg-label\">{data.mics} mics, {gap} m apart</p>\n      <input type=\"range\" min=\"0.5\" max=\"3\" step=\"0.5\" value={gap} onInput={(e) => setGap(Number(e.currentTarget.value))} />\n      <button className=\"min-h-11 rounded-md bg-primary px-4 text-white\" onClick={() => churchHub.answer(`${gap} m`)}>Use {gap} m</button>\n    </div>\n  )\n}" }
```
- `export default function App({ data })`; `data` is your JSON (at most 20,000 characters, as is the TSX). Imports only `react` (it runs on Preact: hooks, events, SVG all work).
- `churchHub.answer(value)` answers the question (text, or anything as JSON; at most 1000 characters). In show_ui it does nothing.
- Tailwind classes with Church Hub's colours only: `bg-app`, `bg-panel`, `bg-field`, `bg-raised`, `bg-selected`, `bg-hover`, `border-line`, `border-line-strong`, `text-fg`, `text-fg-body`, `text-fg-label`, `text-fg-hint`, `bg-primary` (blue: the action), `text-warning`, `text-danger`, `text-ok`, `text-key`, plus `text-white`; spacing, layout, type and `dark:` as usual. Palette colours (`bg-gray-800`, `text-red-500`) make nothing: the tool answers with a `warnings` line naming them, so fix them and show it again. Buttons and inputs at least `min-h-11` (44 px) for phones. No gradients, glows or entrance animations.
- It runs in a sandbox with no network and no way into the app: `fetch`, images from the web, `window.parent` and storage all fail, and one that leaves for a web page (`location.href = …`) is closed. Put what it needs in `data`.
- Keep it small and quick: draw from `data`, no long computations. Any loop that runs more than half a second at once is stopped, and the component with it.
- A TSX error is the tool's error, with its line: fix it and call again. If it throws or takes over 3 s to draw, the person sees its title and a note instead, and the question still takes a typed answer.
