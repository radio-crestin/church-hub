# Mixing workspace design

How the Mixing page looks and behaves: Ableton Live's interaction ideas, drawn in Church Hub's own quiet, near-monochrome system.
Open it before you build or change anything under Mixing (`app/apps/client/src/features/mixing/`).

`DESIGN.md` still rules on colour, type, radii, spacing and themes. Where this page seems to disagree with it, `DESIGN.md` wins.

## What we take from Ableton, and what we leave

We take:
- the single window, with panes that show and hide instead of dialogs
- one selection that every pane follows
- the device chain
- macros
- the browser
- a text for every control, as its tooltip
- one value-control behaviour everywhere
- undo for everything

We leave:
- track colours
- the coloured meters
- the dense skin
- the tiny type

Colour still has a job or it isn't there, the type stays at 12px or larger, and touch targets keep their DESIGN.md sizes.

## The workspace

One window, built from a control bar on top and four panes (Browser, Detail, Changes, Agent) that show and hide around the current view, arranged like the Bible and Songs pages. Controls that shape the sound never open in a modal: a sheet or a dialog is only for what is read now and then (a channel's sound notes and its memory), something destructive (forgetting a console), a first-time setup, or importing a recording (Recordings › Import, a modal over the list).

### Control bar
The control bar is the top row, always visible, and holds only what belongs to the whole page. Every button is an icon with its name; Undo and Redo are icons alone (the user's choice, 2026-12-28), with their name in the tooltip. It holds, left to right:
- **The mixer:** the name of the one that is open, with an `ok` dot on its icon when it is connected and a quiet grey "practice" tag for the practice mixer. It opens the list of mixers, the consoles and Church Hub's virtual ones; one tap opens another, and that only changes what Mixing shows. One that can't be opened says why. New virtual mixer and Add mixer are the list's last rows.
- **The configuration:** a selector of its own for the mixer that is open. Default is always first; the saved ones are added, renamed and deleted in the same list. Choosing one first shows what changes on the console.
- **The view switcher:** a segmented control, where there is no sidebar beside the page.
- **In Agents, the open terminals** (below), which take the room the rest of the bar leaves.
- **Undo and Redo:** at hand whichever panes are open.
- **Copy and Paste:** the selected channel's settings, onto another of its kind.
- **Changes and Agent:** the panes used often, grey while open; a press opens or closes one. A dot on Agent, with "AI is mixing" in its tooltip, shows while an agent session has changes in flight; it doesn't pulse.
- **More:** a menu, with names, for what is used now and then: a virtual mixer's Output and Mixer settings, the sound on this device, the browser, Detail and Arrange panels, and whatever the bar has no room for.

### The mixer's own row
Right over the faders, as wide as they are (`MixerBar`), with what belongs to the mixer that is open:
- **A console's:** which strips the desk shows: **Channels**, **Groups** (the mute groups, then the DCAs), **Outputs** (buses, matrices), **Effects** (FX returns and sends) or **All**, with Main always beside them. The device remembers the tab; All until someone chooses. Only in All do the groups fold. While a DCA's channels are shown alone, the tabs' place says which DCA, with Back. A mute group that is on puts an orange dot on Groups, seen from every tab.
- **A virtual mixer's:** what is used live: its on/off switch, always with On or Off beside it; Mix or Backup while it plays; and the profile that is on, whose menu picks one or edits them. It comes last, as its words change by themselves during a service and must move nothing. From 1280px Add input is at the other end; narrower it is under More, so the profile's name is whole.

**When it doesn't all fit** (`utils/arrangeBar.ts` measures the control bar, whatever the language or the mixer's name), Copy and Paste go in More first, then Changes and Agent, Undo and Redo last; it stays one row, and nothing is in both places; only the open terminals take a row of their own where they don't fit. The mixer's own row stays one row too: narrower than 36rem it leaves out its icons and why the profile is on, and on a phone the profile's name gives way. What comes by itself never moves the faders, as they would jump under a hand: Clear solo adds no row (on a phone it is an icon in the top bar), and an agent at work moves nothing.

On a phone the mixer and its configuration (under the title "Mixing") are in the page's top bar, and all the rest under its ⋮ menu: Undo, Redo, Copy and Paste, a virtual mixer's Add input, and which panes have a tab. The control bar is the row of views alone.

### Views
The views are swapped from the sidebar, where Mixing opens a submenu of them, and with the number keys (`1` to `7`, in the submenu's order) on a computer. What were separate pages are now panes, so the operator keeps their place.
- **The submenu** lists the views in their order (Mixer, Routing & FX, Recordings, Rooms, Stream, Settings, Agents), with no headings among them. The current view is selected (`bg-selected`), and the open Mixing row then isn't.
- **Its place:** Mixing is the sidebar's last page, at the end of Tools, after the church's own pages too, unless someone moves it.
- **Opened and closed by hand:** only by the arrow at the right of Mixing's row, with the mouse, touch or Enter. It starts closed, and stays as it was left, on every page and after a restart, on that device. A press on Mixing goes to Mixing and leaves the list as it is; a mouse over it does nothing. Closed on Mixing, the row itself is selected.
- **Showing or hiding it moves and covers nothing:** the views come after the last page of the sidebar, right under Mixing, and appear at once. Where someone moved Mixing up the list, they are a group of their own at the end, titled "Mixing views". In a short window they are reached by scrolling the sidebar, which never scrolls by itself; closed while scrolled down to, they leave their room until the list is scrolled back up.
- **From the keyboard:** the arrow keys move through it (on the arrow, right opens it, then steps in; left steps out, then closes it; up and down go along the views).
- **The sidebar collapsed to icons:** the arrow is beside Mixing's icon, and the views are smaller icons under it, each with its name as a tooltip.
- **Without a sidebar beside the page** (a phone, Mixing in a window of its own), the control bar has the views as a row of tabs instead. On a phone it is a row of its own under the control bar that scrolls sideways, each view one tap away; the phone's menu has the same submenu as the sidebar.

| View | Like Ableton's | Holds |
|---|---|---|
| Mixer | Mixer section | The full desk: input strips, then buses and FX returns, then the main LR pinned on the right. Mixing opens on it (`/mixing`, user's choice 2026-12-19). |
| Recordings | (none) | Each service recorded track by track over USB: listen back, a virtual soundcheck, notes, and opening a recording in an audio editor. A note or a marker is only a dot on the timeline: its tooltip says it, a press opens it to change or delete it, and dots too close together are one. No list of them takes room under the tracks. |
| Rooms | (none) | Measurement, ring-out, line check and test signals, and suggested EQ and delay for the speakers. |
| Stream | Return tracks | Cameras: every OBS camera lined up with the mixer's sound (a scene × camera grid, like a session view, with the picked scene's test, result and saved settings beside it; `docs/obs-sync.md`). The broadcast mix and its loudness, and Host FX: the effects and plugins that run on this computer for the stream. |
| Settings | Preferences | In sections, a list on the left (chips on a phone): **Devices** (consoles, phones and tablets), with the preacher's channel in one row among them, **Playbooks** and **This device** (its strip size and the panes each view opens with). Stage inputs, performers and backups come later. |
| Agents | (none) | Claude, Codex and Shell in terminals on this computer, each a tab in the control bar like an IDE's. One press switches; × (or `Delete`) closes, asking first while it runs. **+** starts the kind used last at once, and the arrow beside it offers the three kinds. No form, no folder: a terminal always works in Church Hub's own folder. `Ctrl+Shift+[` and `]` switch tabs and `Ctrl+Shift+T` starts one (`⇧⌘[`, `⇧⌘]`, `⌘T` on a Mac), even from inside a terminal, which takes every other key. |

A place whose tools aren't built yet shows what it will hold, in one small shared component, never a task number. Every view and section takes its pane's whole width, its text and fields starting on the left and no wider than reads well; a view with nothing to show says so in the middle of its pane (`DESIGN.md` "Fill the space").

### Panes
Changes and Agent open and close with their name in the control bar, the browser and Detail from its More menu; each closes with the × on itself too, and the shortcuts do both (`Ctrl`/`Cmd`+`Alt` with `B`, `D`, `C`, `A`). Closed, it leaves nothing beside or under the view, which goes to the window's edges. In Settings the menu doesn't name the browser and Detail: they act on a strip, and there is none to choose. On a wide screen the device remembers what is open, per view, and Settings › Mixing › Layout lists it as a table. The view and its panes sit in the same workspace as the Bible and Songs pages: **Arrange panels** in the More menu moves a pane to another column or edge and resizes it, the side column hides from its divider, and Reset puts the default back; the arrangement is saved on the device. On a phone or a narrow window the view and its panes are tabs, and a hidden pane has no tab.
- **Browser (right, over Changes):**
  - It lists snapshots, macros, playbooks, performers, songs and plugins, with one search box on top.
  - Drag an item onto a strip, or select it and press `Enter`, to apply it.
  - Hot-swap: with a strip's slot selected, the browser shows only what fits that slot, and moving through it previews each one live, undoably.
- **Detail (bottom):** the selected channel's device chain, the pane's whole width. See [Devices](#devices). Its header has two named buttons with a small number, the channel's sound notes and what the console's memory says of it; each opens in a dialog.
- **Changes (right, open in Mixer):** a short list, newest first, one line each: when, what, and Undo. Changes made together are one line. A tap opens who made it, what for, each change and its picture, and selects the strip. Over the list are Snapshot and Marker, by name (on a phone Undo and Redo too); both go in the list with "Go back here", one change that can be undone. A marker opens as it is put, ready for its note (what happened there), and the list shows the note under its name. Put while a recording runs, it is among that recording's notes too, at its moment, with the same note; agents read it in both. No explanation, time track or filters. A snapshot compared from the browser shows above the list.
- **Agent (right, under Changes, optional):** the active agent session. It holds a chat or a terminal, the session's changes and their undo. It is the same change log the Changes pane shows.

**What a control does** is in its tooltip, in plain words: what it does, its value and its range, and its shortcut. For example: "High-pass: removes rumble below this frequency. 80 Hz. Drag, or type a value." It is the help for volunteers, so every control has its text in both languages.

## Selection
One channel is selected at a time, with a grey `bg-selected` fill, never a colour. Every pane follows it:
- the Detail pane shows its chain
- the browser filters to what fits it
- the Changes pane highlights its changes
- an agent's "this channel" means it

Arrow keys move the selection along the strips.

## Strips
Strips scale instead of opening more screens. Their size is a setting of the device (Settings › This device), 64, 72 or 88px wide; a phone always shows compact strips:
- **Compact (the phone):** the name, mute, the fader and the meter.
- **Standard:** adds pan, solo, a sends summary and the gain-reduction meter.
- **Tall (the Mixer view on a large screen):** adds the EQ curve thumbnail and the device chain's on/off buttons.

Other strip rules:
- **Groups:** DCAs and bus groups fold, like Ableton's group tracks.
- **Nothing is held by hand:** moving a control never keeps agents or automation from it later. An automatic rule writes a value only at the moment that changes it, so it doesn't fight a hand in between.
- **No track colours.** A strip is told apart by its name, its icon (mic, instrument, playback, bus) and its position.

## Devices
The Detail pane shows the selected channel's processing as a horizontal chain, left to right in signal order: gate, EQ, compressor, insert FX, sends, then the host FX and plugins when Stream processing is on.
- **Each device is a panel:**
  - Its title row has an on/off activator, the device name, a fold chevron and "⋯".
  - Folded, it shows only its title row.
  - It keeps one visualisation where that helps more than numbers: the EQ curve over the live RTA, the compressor's transfer curve with the gain-reduction meter, the gate's threshold over the level.
- **Curves are drawn in greys:**
  - The curve in `text`, the RTA in `meter` green at low opacity, and the grid in `border`.
  - The band handles are 12px circles with a 44px hit area on touch.
  - The selected band gets a `focus` ring.
- **Ordering:** a device can be moved within the chain where the console allows it (insert FX, host plugins); fixed blocks are shown in place without a drag handle.

## Macros
Macros are like Ableton's rack macros, for the people who aren't sound engineers.
- **What one is:** a single named control that moves several parameters within limits, for example:
  - "Preacher louder": the preacher's fader and comp makeup, capped at the safety limit.
  - "Band softer": the band DCA.
  - "Warm voice": a low-shelf plus a high-cut.
- **Who makes them:** an engineer builds them in Settings (Map mode, below), or an agent proposes them. They live in the browser.
- **Where they show:**
  - Up to eight are pinned to the phone.
  - On the phone they are the main controls: big rows with a slider and a reset.
- **Safety:** each macro's range is clamped by the safety rules, so a volunteer can't turn the preacher off with one.

## Map mode
Map mode is a toggle in Settings and the control bar, like Ableton's Key and MIDI Map modes.
- **While it's on:** every mappable control shows a quiet outline, in `border-strong`.
- **Click a control, then:**
  - add it to a macro, with its own minimum and maximum
  - or bind it to a hardware control (MIDI, a Stream Deck key)
  - or allow or forbid it for agents, which shapes what an agent token may change
- **Off:** the outlines go and the page is quiet again.

## Value controls
Faders, knobs and numeric fields all behave the same, like Ableton's:
- **Drag:** vertically for knobs and numbers, along the track for faders. A drag moves in clear steps, never in jittery tenths: a fader by 0.5 dB above -10 dB, 1 dB to -30, 2 dB to -60 and 5 dB below; a pan by 10; a stepped value by its step; a frequency, time or Q to two significant digits (120 Hz, 1.2 kHz). Hold `Shift` for fine, unstepped moves.
- **The fader:** a pill cap on a track filled up to the level, small marks every 10 dB and a longer one at 0 dB, the level read out above it.
- **Double-click (double-tap on touch):** resets to the default.
- **Type a value:** click a number, or press `Enter` on the focused control, and units are understood ("-6", "120hz", "2k").
- **Arrow keys:** step it; `Shift` with an arrow takes fine steps.
- **Scroll wheel:** only while the control has focus, so scrolling the page never moves a fader.
- **Readout:** while dragging, the value shows next to the pointer in `tabular-nums`.
- **On a phone:** a control expands under the finger to a larger slider, then returns.
- **Commits:** every change goes through the change log, so it can be undone. A drag is one change, not hundreds.

## Meters and analysers
- **Meters are thin and coloured like a console's** (the user's choice):
  - The level is `meter` green, turning `meter-hot` amber above -6 dBFS.
  - The peak-hold tick takes the colour of where it sits.
  - Clipping is `clip` red: a clipped strip's cap above its meter fills in `clip` and holds until clicked. The Mixing page never shows the projector's `live` red, so the two don't meet.
  - Gain reduction is a second thin bar that grows down from the top, in `clip` red, as a console shows it. Its shape, a bar from the top beside the meter, keeps it apart from the clip light's cap.
- **The RTA and spectrograms** are `meter` green: the RTA a low-opacity fill, the spectrogram a ramp ordered by brightness, even steps in dB from -80 to -10 dBFS: from `bg-field` halfway to `meter` under the EQ curve (so the curve and its labels stay readable; the labels also sit on a halo of `bg-field`), and from `bg-field` through `meter` to `fg` at the loudest in the Analyser panel. No rainbow.
- **Updates:** everything is pushed over `/ws` only while visible (epic CH-259), and drawn in the browser at the display's frame rate (the bars of the meters as each of the console's 20 levels a second comes, and once in between, and only when one moved).
  - A page watches a meter set (`levels`, `rta`) while it is on screen, focused or not (like X AIR Edit, so an operator in OBS still sees them); it stops on hide or unmount, and the console stops streaming once nobody watches.
  - The RTA draws under the EQ curve, and in the Analyser panel at the end of the Detail pane's chain, as a spectrum or a spectrogram. Each has its own Spectrum / Spectrogram switch in its title row, remembered on the device.
  - The spectrogram is a console's waterfall, as X Air Edit's EQ shows it: frequency across, on the EQ curve's 20 Hz – 20 kHz log axis, and time down, the newest frame at the top. It keeps the last 6 seconds, a row per 50 ms of wall time whatever rate the frames come at, at the canvas's own pixel width (no stretched image) and in whole device pixels (no blur). It glides down between frames, so a frame shows the moment it arrives; after a pause of over half a second (a hidden tab, a lost console) it starts again rather than join the two.

## Undo, history and safety
- **Undo instead of confirming:** nothing asks "are you sure?" when it can be undone. `Cmd/Ctrl+Z` undoes the last mixing change, whoever made it: the operator, an agent or a macro.
- **Snapshots and markers:** Snapshot in Changes keeps the mix as it is now, Marker marks the moment, with a note; "Go back here" on either brings the sound back.
- **Safety rules show where they act:** a blocked change shows its reason on its line in the Changes pane, never as a toast that disappears. The preacher's channel, which agents and automation can't mute or turn down, is marked nowhere else on the Mixing pages.

## Phones
The Mixing views are a row of tabs (and a submenu in the menu); under it the current view and its panes are tabs of their own (44px high), with their icons on a tablet; then, on the Mixer view, the mixer's own row:
- the browser
- the Detail pane: one device at a time, swiped sideways
- Changes
- the agent pane

On the phone too, Mixing opens on the Mixer view, with the compact strips and the pinned macros. What the mixer does by itself, for a scene, a song or always, is on the Automations page ([how it works](../../app/apps/server/src/service/automations/README.md)). Touch targets are 44px.

A phone mixes through Church Hub's own pairing and remote access, and plays the test signal of the phone line check from a link with no sign-in: [mixing-phones.md](../mixing-phones.md).

## Copy
Sentence case, plain words, and Church Hub's names. Each new string goes in the `mixing` i18n namespace, in English and Romanian.
