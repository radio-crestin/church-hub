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
- the info line
- one value-control behaviour everywhere
- undo for everything

We leave:
- track colours
- the coloured meters
- the dense skin
- the tiny type

Colour still has a job or it isn't there, the type stays at 12px or larger, and touch targets keep their DESIGN.md sizes.

## The workspace

One window, built from a control bar on top, a stripe of icons down each side, and five panes (Browser, Detail, Changes, Agent, Recordings) that show and hide around the current view, arranged like the Bible and Songs pages. Nothing about mixing opens in a modal: a sheet or a dialog is only for something destructive (forgetting a console), a first-time setup, or importing a recording (Recordings › Import, a modal over the list).

### Control bar
The control bar is the top row, always visible, with only what a Sunday uses. In the Mixer view the operator mostly mixes by hand, so nothing else competes with the desk. It holds, left to right:
- **The console:** its name, with an `ok` dot when it is connected, and a quiet grey "practice" tag for the practice mixer.
- **Agent activity:** a small "AI is mixing" indicator while an agent session has changes in flight. It is grey and doesn't pulse; clicking it opens the agent pane.
- **The state of safety:** "Preacher protected", with a lock icon.
- **Monitor audio.**
- **Undo and redo:** these act on the shared change log, and their tooltips name what they will undo.

### Stripes
As in IntelliJ, a narrow stripe of icons runs down each side of the workspace on a wide screen, so everything opens in one click, whatever the view. Each icon names itself and its shortcut in a tooltip beside it:
- **Left:** the views (selected one filled `bg-selected`), then a hairline, then the Browser and Detail panes.
- **Right:** the Agent, Changes and Recordings panes, and Arrange panels at the bottom.

A blue dot on an icon's corner means something there waits for the person: the Agents view while an agent asks a question, and the Agent pane while the session running a playbook does. The app's sidebar shows the same dot on Mixing, from any page.

### Views
The views are swapped from the left stripe, and with `Tab` and number keys on a computer. There are five on the stripe (keys `1` to `5`): Service, Mixer, Stream, Agents and Settings. Recordings opens in full from its pane, and Rooms is a section of Settings, beside the mixer's own settings. On a phone they are a row of tabs of their own under the control bar that scrolls sideways, each view one tap away.

| View | Like Ableton's | Holds |
|---|---|---|
| Service | Session view | The service's items as rows (songs, sermon, prayer). Launching a row recalls its mix, and a row follows the presentation when "Follow" is on. Strips sit below. |
| Mixer | Mixer section | The full desk: input strips, then buses and FX returns, then the main LR pinned on the right. |
| Recordings (from its pane) | (none) | Each service recorded track by track over USB: listen back, a virtual soundcheck, notes, and opening a recording in an audio editor. |
| Stream | Return tracks | Cameras: every OBS camera lined up with the mixer's sound (a scene × camera grid, like a session view, with the picked scene's test, result and saved settings beside it; `docs/obs-sync.md`). The broadcast mix and its loudness, and Host FX: the effects and plugins that run on this computer for the stream. |
| Settings | Preferences | In sections, a list on the left (chips on a phone): **Devices** (consoles, phones and tablets), **Rooms** (measurement, ring-out, line check and test signals, and suggested EQ and delay for the speakers), **Safety** (the preacher's channel), **Playbooks**, **Terminals** (agent sessions and their tokens), and **This device** (its strip size, info line and the panes each view opens with). Stage inputs, performers and backups come later. |

A place whose tools aren't built yet shows what it will hold, in one small shared component, never a task number. Every view and section is left-aligned in a column as wide as reads well, never centred in the window.

### Panes
Panes are shown and hidden from the stripes and with shortcuts (`Ctrl`/`Cmd`+`Alt` with `B`, `D`, `C`, `A`, `R`). On a wide screen the device remembers what is open, per view, and Settings › Mixing › Layout lists it as a table. The view and its panes sit in the same workspace as the Bible and Songs pages: **Arrange panels** at the foot of the right stripe moves a pane to another column or edge and resizes it, the side column hides from its divider, and Reset puts the default back; the arrangement is saved on the device. On a phone or a narrow window the view and its panes are tabs.
- **Browser (left, 248px like the sidebar):**
  - It lists mixes, snapshots, macros, playbooks, performers, songs and plugins, with one search box on top.
  - Drag an item onto a strip, or select it and press `Enter`, to apply it.
  - Hot-swap: with a strip's slot selected, the browser shows only what fits that slot, and moving through it previews each one live, undoably.
- **Detail (bottom):** the selected channel's device chain. See [Devices](#devices).
- **Changes (right, open in Service and Mixer):** every change to the mixer, whoever made it, with Undo, and what is held by hand. Then lanes over time for each service: changes by source (operator, AI, console, automatic rule), recordings, snapshots and notes. Scrub to a moment, then compare it with now or restore it. Like Ableton's Arrangement view, but beside the desk rather than in place of it.
- **Agent (right, under Changes, optional):** the Sunday's playbooks and the chat with the agent running one, its checklist pinned over the conversation (also in the Agents view), then the agents' changes with their undo (the same change log the Changes pane shows) and their pages. Its sections fold, move and hide, by the person or an agent.
- **Recordings (right, optional):** Record (its routing asked first) and the recording running now with Pause and Stop, then the last few recordings and the way to all of them.

**Info line:** a single line at the bottom-left. It explains whatever is under the pointer or has focus, in plain words: what the control does, its value and its range, and its shortcut. For example: "High-pass: removes rumble below this frequency. 80 Hz. Drag, or type a value." It is the help for volunteers, so every control has its text in both languages. It is `text-hint`, 12px, and can be hidden in Settings › This device.

## Selection
One channel is selected at a time, with a grey `bg-selected` fill, never a colour. Every pane follows it:
- the Detail pane shows its chain
- the browser filters to what fits it
- the Changes pane highlights its changes
- the info line names it
- an agent's "this channel" means it

Arrow keys move the selection along the strips.

## Strips
Strips scale instead of opening more screens. Their size is a setting of the device (Settings › This device), 64, 72 or 88px wide; a phone always shows compact strips:
- **Compact (the phone and the Service view):** the name, mute, the fader and the meter.
- **Standard:** adds pan, solo, a sends summary and the gain-reduction meter.
- **Tall (the Mixer view on a large screen):** adds the EQ curve thumbnail and the device chain's on/off buttons.

Other strip rules:
- **Groups:** DCAs and bus groups fold, like Ableton's group tracks.
- **The preacher's channel** carries its lock icon in every size.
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
  - Up to eight are pinned to the Service view and to the phone.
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
- **Updates:** everything is pushed over `/ws` only while visible (epic CH-259), and drawn in the browser at the display's frame rate.
  - A page watches a meter set (`levels`, `rta`) while it is on screen and the window has focus; it stops on hide, blur or unmount, and the console stops streaming once nobody watches.
  - The RTA draws under the EQ curve, and in the Analyser panel at the end of the Detail pane's chain, as a spectrum or a spectrogram. Each has its own Spectrum / Spectrogram switch in its title row, remembered on the device.
  - The spectrogram is a console's waterfall, as X Air Edit's EQ shows it: frequency across, on the EQ curve's 20 Hz – 20 kHz log axis, and time down, the newest frame at the top. It keeps the last 6 seconds, a row per 50 ms of wall time whatever rate the frames come at, at the canvas's own pixel width (no stretched image) and in whole device pixels (no blur). It glides down between frames, so a frame shows the moment it arrives; after a pause of over half a second (a hidden tab, a lost console) it starts again rather than join the two.

## Undo, history and safety
- **Undo instead of confirming:** nothing asks "are you sure?" when it can be undone. `Cmd/Ctrl+Z` undoes the last mixing change, whoever made it: the operator, an agent or a macro.
- **Capture:** like Ableton's Capture MIDI. "Capture" in Changes saves the last stretch of live changes as a snapshot, after the fact.
- **Safety rules show where they act:** a blocked change shows its reason in the info line and in the Changes pane, never as a toast that disappears.

## Phones
The Mixing views are a row of tabs under the control bar, and under them the current view and its panes are tabs of their own (44px high):
- the browser
- the Detail pane: one device at a time, swiped sideways
- Changes
- the agent pane
- Recordings

The phone's home is the Service view with compact strips and the pinned macros. Touch targets are 44px.

A phone mixes through Church Hub's own pairing and remote access, and plays the test signal of the phone line check from a link with no sign-in: [mixing-phones.md](../mixing-phones.md).

## Copy
Sentence case, plain words, and Church Hub's names: "Service", not "Session". Each new string goes in the `mixing` i18n namespace, in English and Romanian.
