# Mixer design

How the Mixer page looks and behaves: Ableton Live's interaction ideas, drawn in Church Hub's own quiet, near-monochrome system.
Open it before you build or change anything under Mixing (`app/apps/client/src/features/mixing/`).

`DESIGN.md` still rules on colour, type, radii, spacing and themes. Where this page seems to disagree with it, `DESIGN.md` wins.

## What we take from Ableton, and what we leave

We take:
- the single window, with panes that open beside the faders when asked for
- one selection that every pane follows
- the device chain
- macros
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
**Mixer opens on the faders, and nothing else is open until someone asks for it.** Three things are always in sight, by name: which mixer is open and who hears it, Listen, and the agent. Anything done in a service (the hall's mix, the stream's mix, hearing either, undoing, asking the agent) is at most two taps from there. What is set up once is in Settings, never on the way.

Each thing has one place. Before you add a button, find the place that has its kind already:

| What | Its one place |
|---|---|
| Anything one hears or moves now | Mixer, the first tab |
| One channel's sound, its effects, then its setup | the panel its name opens under the faders |
| The console's effects | the Effects strips, their racks under them |
| Hearing the hall, the stream or a monitor in headphones | the Listen window |
| What changed, snapshots, markers | the Changes panel |
| Asking the agent | the Agent panel beside the faders, the same conversation large on Agents |
| What was recorded | Recordings |
| The hall itself: its plan, measuring it, stopping feedback, checking cables | Room |
| What a mixer sends where, its preferences and backups | Settings › Mixing › Devices, the mixer's page |
| Effects on this computer, plug-ins, the sound card | Settings › Mixing › Effects on this computer |
| Lining cameras up with the sound | Settings › Livestream › Cameras |

Controls that shape the sound never open in a modal on a computer: a sheet or a dialog is only for what is read or chosen now and then (all meters, the console's own snapshots, adding an effect), something destructive (forgetting a console), a first-time setup, or importing a recording.

### Tabs
Mixer's pages are tabs at its top (`features/mixing/tabs/`), in every size of window; the app's side menu has one Mixer row. No page of Mixer goes back into that menu.
- **The four:** Mixer, Agents, Recordings, Room, in this order until someone moves them. A new one needs a job none of them has.
- **Each device arranges its own:** drag a tab, or right-click it (a long press on a phone, the Menu key) for Open in a new window, Always open in a new window, Move left, Move right and Hide. **Tabs** at the end of the row lists all of them, with the same drag, Show and Hide, and Reset; on a phone it is Arrange tabs under ⋮. It says how many are hidden, so none is lost. Mixer can't be hidden: something always opens.
- **A hidden tab still opens** from a link, a guide or an agent's step; it is in the row while it is open.
- **In a window of its own** a tab is just its page, without tabs or side menu. In the desktop app the windows left open come back when the app starts again. "Always open in a new window" is the church's choice (Settings › Sidebar holds it), the order and what is hidden are the device's.
- **Keys:** `1` to `4` open the tabs shown, in their order.
- Arranging tabs never writes to a mixer and never loses anything saved.

### Control bar
On the Mixer tab only, over the faders, one row. Every button is an icon with its name; Undo and Redo are icons alone (the user's choice, 2026-12-28), with their name in the tooltip. It holds, left to right:
- **The mixer:** its name and, under it, who hears it ("Heard in the hall", "Heard on the stream", "On, not on the stream"), with an `ok` dot on its icon when it is connected and a quiet grey "demo" tag for the practice mixer. It opens the list of mixers, the consoles and Church Hub's virtual ones, each with who hears it; one tap opens another, and that only changes what Mixer shows. One that can't be opened says why. New virtual mixer and Add mixer are the list's last rows.
- **The configuration:** a selector of its own for the mixer that is open. Default is always first; the saved ones are added, renamed and deleted in the same list, and the console's own snapshots open from its last row. Choosing one first shows what changes on the console.
- **Undo and Redo:** at hand whichever panes are open.
- **Copy and Paste:** the selected channel's settings, onto another of its kind.
- **Listen:** opens the Listen window. A dot while the mixer's own headphones hear a channel alone; that is stopped in the window.
- **Changes and Agent:** the panels at the right, grey while open; a press opens or closes one. A dot on Agent, with "AI is mixing" in its tooltip, shows while an agent session has changes in flight; it doesn't pulse.
- **More:** a menu, with names, for what is used now and then: all meters, a virtual mixer's Output, this mixer's settings, Mixing settings, and whatever the bar has no room for.

### The mixer's own row
Right over the faders, as wide as they are (`MixerBar`), with what belongs to the mixer that is open:
- **A console's:** which strips the desk shows: **Channels**, **Groups** (the mute groups, then the DCAs), **Outputs** (buses, matrices), **Effects** (FX returns and sends) or **All**, with Main always beside them. The device remembers the tab; All until someone chooses. Only in All do the groups fold. While a DCA's channels are shown alone, the tabs' place says which DCA, with Back. A mute group that is on puts an orange dot on Groups, seen from every tab.
- **A virtual mixer's:** what is used live: its on/off switch, always with On or Off beside it; Mix or Backup while it plays; and the profile that is on, whose menu picks one or edits them. It comes last, as its words change by themselves during a service and must move nothing. From 1280px Add input is at the other end; narrower it is under More, so the profile's name is whole.

**When it doesn't all fit** (`utils/arrangeBar.ts` measures the control bar, whatever the language or the mixer's name), Copy and Paste go in More first, then Changes and Agent, Undo and Redo last; Listen always stays; it is one row, and nothing is in both places. The mixer's own row stays one row too: narrower than 36rem it leaves out its icons and why the profile is on, and on a phone the profile's name gives way. What comes by itself never moves the faders, as they would jump under a hand: a solo only puts a dot on Listen, an agent at work moves nothing, and a mixer that sends no levels says so under its own name, with the rest in its list.

### Agents, Recordings and Room
- **Agents:** Claude, Codex and Shell on this computer, each a tab in the row right above the conversation, like an IDE's. Nothing running, the page opens one by itself: the kind used last here. One press switches; × (or `Delete`) closes, asking first while it runs. **+** always asks which kind, in a small window. At the row's end, a small switch shows the session as a conversation or as its terminal. Which devices reach the terminals is a setting (Settings › Mixing), not a row here. No form, no folder: a terminal always works in Church Hub's own folder. `Ctrl+Shift+[` and `]` switch tabs and `Ctrl+Shift+T` opens that window (`⇧⌘[`, `⇧⌘]`, `⌘T` on a Mac), even from inside a terminal, which takes every other key. At the right, the Sunday's guides, what waits for an OK, what agents changed and the pages they made.
- **Recordings:** each service recorded track by track over USB: listen back, a virtual soundcheck, notes, and opening a recording in an audio editor. A note or a marker is only a dot on the timeline: its tooltip says it, a press opens it to change or delete it, and dots too close together are one. No list of them takes room under the tracks.
- **Room:** four jobs, a tab each: **Plan** (from above, in 3D, pictures), **Measure** (a new measurement, then its results with the EQ and delay it suggests), **Stop feedback** and **Check cables**.

A place whose tools aren't built yet shows what it will hold, in one small shared component, never a task number. Every page and section takes its whole width, its text and fields starting on the left and no wider than reads well; one with nothing to show says so in the middle of its place (`DESIGN.md` "Fill the space").

### Panes
Around the faders on a wide screen (from 1024px), closed until someone opens them; each device keeps what it left open. One is under the faders, one at their right: opening Agent closes Changes, so the faders always keep their room. Each closes with its name in the bar, the × on itself, or its keys (`Ctrl`/`Cmd`+`Alt` with `D`, `C`, `A`), and leaves nothing beside the faders. Its divider resizes it, and the column at the right shuts from it. Nothing else is arranged: no panel moves elsewhere.

On a phone and a narrow window a pane is a sheet over the page, never a tab beside the page's own tabs.
- **A channel (under the faders):** a press on a strip's name opens it, titled with the channel's name: its device chain, the pane's whole width ([Devices](#devices)). Its header has two named buttons with a small number, the channel's sound notes and what the console's memory says of it; each opens in a dialog.
- **Changes (right):** All changes, a short list, newest first, one line each: when, what, and Undo; or Snapshots, the mixes kept, to go back to or compare. Changes made together are one line. A tap opens who made it, what for, each change and its picture, and selects the strip. Over the list are Snapshot and Marker, by name; both go in the list with "Go back here", one change that can be undone. A marker opens as it is put, ready for its note (what happened there), and the list shows the note under its name. Put while a recording runs, it is among that recording's notes too, at its moment, with the same note; agents read it in both. No explanation, time track or filters. A snapshot compared with another shows above the list.
- **Agent (right):** the conversation open on Agents, the same one, beside the faders it moves, with one line while something it proposed waits for an OK. A button opens it large, on its tab.

### Listen
One window for hearing something on this device, from one button by its name: the hall first, then the stream, then each monitor by its bus's name, and what the mixer's own headphones hear. What plays, its level and Stop stay at its top. A mix that isn't on USB yet says "Not set up yet", with Set up beside it. A row and what plays have the same name.

**What a control does** is in its tooltip, in plain words: what it does, its value and its range, and its shortcut. For example: "High-pass: removes rumble below this frequency. 80 Hz. Drag, or type a value." It is the help for volunteers, so every control has its text in both languages.

## Selection
One channel is selected at a time, with a grey `bg-selected` fill, never a colour. Every pane follows it:
- its panel shows its chain
- the Changes pane highlights its changes
- an agent's "this channel" means it

Arrow keys move the selection along the strips.

## Strips
Strips scale instead of opening more screens. Their size is a setting of the device (Settings › Mixing › Layout), 64, 72 or 88px wide; a phone always shows compact strips:
- **Compact (the phone):** the name, mute, the fader and the meter.
- **Standard:** adds pan, solo, a sends summary and the gain-reduction meter.
- **Tall (on a large screen):** adds the EQ curve thumbnail and the device chain's on/off buttons.

Other strip rules:
- **Groups:** DCAs and bus groups fold, like Ableton's group tracks.
- **Nothing is held by hand:** moving a control never keeps agents or automation from it later. An automatic rule writes a value only at the moment that changes it, so it doesn't fight a hand in between.
- **No track colours.** A strip is told apart by its name, its icon (mic, instrument, playback, bus) and its position.

## Devices
The channel's panel shows its processing as a horizontal chain, left to right in signal order: input, gate, EQ, compressor, insert FX, sends, then its setup, which is done once. Under it, the effects this computer adds to the channel and the way to add one. On a phone the chain is one column.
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
- **Who makes them:** an engineer builds them in Settings (Map mode, below), or an agent proposes them. Where they are pinned is open: Mixer has no place for them until they are built.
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
  - Clipping is `clip` red: a clipped strip's cap above its meter fills in `clip` and holds until clicked. Mixer never shows the projector's `live` red, so the two don't meet.
  - Gain reduction is a second thin bar that grows down from the top, in `clip` red, as a console shows it. Its shape, a bar from the top beside the meter, keeps it apart from the clip light's cap.
- **The RTA and spectrograms** are `meter` green: the RTA a low-opacity fill, the spectrogram a ramp ordered by brightness, even steps in dB from -80 to -10 dBFS: from `bg-field` halfway to `meter` under the EQ curve (so the curve and its labels stay readable; the labels also sit on a halo of `bg-field`), and from `bg-field` through `meter` to `fg` at the loudest in the Analyser panel. No rainbow.
- **Updates:** everything is pushed over `/ws` only while visible (epic CH-259), and drawn in the browser at the display's frame rate (the bars of the meters as each of the console's 20 levels a second comes, and once in between, and only when one moved).
  - A page watches a meter set (`levels`, `rta`) while it is on screen, focused or not (like X AIR Edit, so an operator in OBS still sees them); it stops on hide or unmount, and the console stops streaming once nobody watches.
  - The RTA draws under the EQ curve, and in the Analyser panel at the end of the channel's chain, as a spectrum or a spectrogram. Each has its own Spectrum / Spectrogram switch in its title row, remembered on the device.
  - The spectrogram is a console's waterfall, as X Air Edit's EQ shows it: frequency across, on the EQ curve's 20 Hz – 20 kHz log axis, and time down, the newest frame at the top. It keeps the last 6 seconds, a row per 50 ms of wall time whatever rate the frames come at, at the canvas's own pixel width (no stretched image) and in whole device pixels (no blur). It glides down between frames, so a frame shows the moment it arrives; after a pause of over half a second (a hidden tab, a lost console) it starts again rather than join the two.

## Undo, history and safety
- **Undo instead of confirming:** nothing asks "are you sure?" when it can be undone. `Cmd/Ctrl+Z` undoes the last mixing change, whoever made it: the operator, an agent or a macro.
- **Snapshots and markers:** Snapshot in Changes keeps the mix as it is now, Marker marks the moment, with a note; "Go back here" on either brings the sound back.
- **Safety rules show where they act:** a blocked change shows its reason on its line in the Changes pane, never as a toast that disappears. The preacher's channel, which agents and automation can't mute or turn down, is marked nowhere else in Mixer.

## Phones
The top bar has the page's name with, under it, the mixer that is open and who hears it (a tap chooses another), then Listen, the agent and ⋮, which has all the rest by name: Undo, Redo, Copy, Paste, Changes, the configuration, a virtual mixer's Add input, settings, Arrange tabs. Under it the four tabs, 44px high, then the mixer's own row and the faders, compact, down to the bottom bar. A strip's name, the agent, Changes and the guides open as sheets over the faders; closed, one is where one was. Touch targets are 44px.

What the mixer does by itself, for a scene, a song or always, is on the Automations page ([how it works](../../app/apps/server/src/service/automations/README.md)).

A phone mixes through Church Hub's own pairing and remote access, and plays the test signal of the phone line check from a link with no sign-in: [mixing-phones.md](../mixing-phones.md).

## Copy
Sentence case, plain words, and Church Hub's names. Each new string goes in the `mixing` i18n namespace, in English and Romanian.
