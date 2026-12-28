# X AIR Edit parity: what Church Hub edits on an X Air console

Every screen and parameter of Behringer's X AIR Edit (XR12, XR16, XR18, X18), its OSC address, and where Church Hub's Mixing edits it (CH-323, CH-336).
The protocol reference is Behringer's "X AIR Mixer OSC Document" (fw 1.11), its `Parameters.txt` for firmware 1.14, and Patrick-Gilles Maillot's X Air tools; the driver's catalogue is `app/packages/mixer-osc/src/drivers/xair/`.

Status:
- **Edits**: Church Hub's UI edits it.
- **Shown**: shown, not edited, for the reason given.
- **Left out**: deliberately not offered, for the reason given.
- **Verify**: built from the documents; the read-only check on the church's XR18 confirms it (the list at the end).

Every write goes through `POST /api/mixing/apply` and the change log (Undo), and the driver reads the value back after writing it. Where: **Detail** is the Detail pane of the selected strip, **Mixer** the Mixer view, **Routing & FX** the view after Mixer, its sections In/Out, Effects, Console snapshots, Meters and Preferences.

## Channels `/ch/01..16`, Aux in `/rtn/aux`, FX returns `/rtn/1..4`

| X AIR Edit | OSC | Church Hub | Where |
|---|---|---|---|
| Name | `config/name` (12 chars) | Edits | Detail › Setup |
| Colour (8, normal or inverted) | `config/color` | Edits (a list: Church Hub's strips stay grey, DESIGN.md) | Detail › Setup |
| Icon | none on X Air (X AIR Edit keeps it in the app) | n/a | |
| Source | `config/insrc` (In 1-16, aux L/R, off) | Edits | Detail › Setup |
| USB return source and switch, trim | `config/rtnsrc`, `preamp/rtnsw`, `preamp/rtntrim` | Edits | Detail › Setup |
| Gain, phantom | `/headamp/01..24/gain`, `phantom` | Edits | Detail › Input |
| Polarity, low cut on, frequency | `preamp/invert`, `hpon`, `hpf` | Edits | Detail › Input |
| Stereo link | `/config/chlink/1-2..15-16` | Edits | Detail › Setup |
| Gate: on, mode, threshold, range, attack, hold, release | `gate/*` | Edits; Verify the mode order | Detail › Gate |
| Gate key source and filter | `gate/keysrc`, `gate/filter/on,type,f` | Edits | Detail › Gate, Key row |
| Compressor: on, mode, ratio, threshold, knee, gain, attack, release, mix | `dyn/*` | Edits | Detail › Compressor |
| Compressor detector, envelope, hold, auto | `dyn/det,env,hold,auto` | Edits | Detail › Compressor (Show every parameter) |
| Compressor key source and filter | `dyn/keysrc`, `dyn/filter/*` | Edits | Detail › Compressor, Key row |
| EQ on, 4 bands (type, frequency, gain, Q), RTA under the curve | `eq/on`, `eq/1..4/type,f,g,q` | Edits | Detail › EQ |
| Insert on, FX slot | `insert/on`, `insert/fxslot` | Edits (the driver wrote the X32's `insert/sel` before; Verify) | Detail › Insert, with the slot's full effect editor |
| Gate and compressor presets (Kick, Snare, Acoustic, Vocal; Kick, Snare, Bass, Vocal) | `gate/*`, `dyn/*` | Edits, one change, one Undo (values captured from X AIR Edit) | Detail, the strip's ⋯ menu |
| EQ reset | `eq/1..4` (6 on buses and main) | Edits, X AIR Edit's flat bands | Detail, the strip's ⋯ menu |
| Copy and paste a strip | every section | Edits: config, input, gate, EQ, compressor and sends, as chosen; same kind of strip; one Undo | Detail, Copy / Paste |
| Sends 1-10: level | `mix/01..10/level` | Edits | Detail › Sends |
| Sends: tap, pan on linked buses | `mix/NN/tap`, `pan` | Edits | Detail › Sends |
| Fader, mute, pan | `mix/fader,on,pan` | Edits | Mixer, Detail |
| To main LR | `mix/lr` | Edits | Detail › Setup |
| DCA membership | `grp/dca` (4 bits) | Edits | Detail › Setup, chips |
| Mute group membership | `grp/mute` (4 bits) | Edits | Detail › Setup, chips |
| Automix group, weight | `automix/group`, `weight` | Edits | Detail › Setup |
| Solo | `/-stat/solosw/01..54` | Edits through Listen (exclusive, safety-checked); Clear solo | Mixer |
| FX return: its effect | `/fx/N/*` | Edits | Detail (an FX return shows its effect's rack) |

## Buses `/bus/1..6`, FX sends `/fxsend/1..4`, Main `/lr`

| X AIR Edit | OSC | Church Hub | Where |
|---|---|---|---|
| Name, colour | `config/name,color` | Edits | Detail › Setup |
| Bus link | `/config/buslink/1-2,3-4,5-6` | Edits | Detail › Setup |
| Compressor (with key source) | `dyn/*` | Edits | Detail › Compressor |
| Insert | `insert/on`, `insert/fxslot` | Edits | Detail › Insert |
| EQ mode PEQ / GEQ / TEQ, 6 bands, every band type (LCut, LShv, PEQ, VEQ, HShv, HCut) | `eq/mode`, `eq/1..6/*` | Edits | Detail › EQ |
| 31-band graphic EQ | `geq/20 .. geq/20k` | Edits (31 faders) | Detail › EQ in GEQ/TEQ mode |
| Fader, mute, pan, to main | `mix/*` | Edits | Mixer, Detail › Setup |
| DCA and mute groups | `grp/dca,mute` | Edits | Detail › Setup |

## DCAs `/dca/1..4`, mute groups `/config/mute/1..4`

| X AIR Edit | OSC | Church Hub | Where |
|---|---|---|---|
| DCA fader, mute | `/dca/N/fader,on` | Edits | Mixer |
| DCA name, colour | `/dca/N/config/name,color` | Edits | Mixer (DCA strip's edit button), Detail › Setup |
| DCA level | `/meters/8` | Shown | Mixer (DCA meters) |
| DCA spill (show only a DCA's strips) | X AIR Edit's view | Edits | Mixer › Groups, Channels on the DCA's strip |
| Mute group masters | `/config/mute/1..4` | Edits, with each group's strips | Mixer › Groups |

## Effects `/fx/1..4`

| X AIR Edit | OSC | Church Hub | Where |
|---|---|---|---|
| FX type (61) | `/fx/N/type` | Edits, by name and family; Verify the type order | Routing & FX › Effects, Detail (FX return, insert) |
| Every FX parameter, in its own units | `/fx/N/par/01..` | Edits, each by its name and unit (ms shown in s from 1000, Hz in k); a switch as a toggle, a choice by its word; double-click resets to the type's default; stereo pairs labelled A/B (Mid/Side) | Routing & FX › Effects, Detail |
| Tap tempo | the delays' Time | Edits | Routing & FX › Effects, beside the type |
| Changing the type | `/fx/N/type` | Edits; Undo brings back the old type and its settings | Routing & FX › Effects |
| GEQ/TEQ effects | `/fx/N/par/*` | Edits as band faders | Routing & FX › Effects |
| Where a slot is heard | inserts, FX return | Shown | Routing & FX › Effects |
| FX send level and mute | `/fxsend/N/mix/fader,on` | Edits | Mixer |

## In/Out (routing)

| X AIR Edit | OSC | Church Hub | Where |
|---|---|---|---|
| Main out and phones source | `/routing/main/01..02` | Edits; Verify the address | Routing & FX › In/Out |
| Aux outs 1-6: source and tap | `/routing/aux/01..06/src,pos` | Edits, per model (XR18 6, XR16 4, XR12 2); Verify the address | Routing & FX › In/Out |
| Ultranet (P16) 1-16: source and tap | `/routing/p16/01..16/src,pos` | Edits | Routing & FX › In/Out |
| USB sends 1-18: source and tap | `/routing/usb/01..18/src,pos` | Edits | Routing & FX › In/Out |
| Who relies on an out | Church Hub's monitors, recordings, rooms | Shown on each row ("Used by") | Routing & FX › In/Out |
| USB returns per channel | `config/rtnsrc`, `preamp/rtnsw` | Edits | Detail › Setup |

## Console snapshots `/-snap`

| X AIR Edit | OSC | Church Hub | Where |
|---|---|---|---|
| 64 snapshots: names, last loaded | `/-snap/01..64/name`, `/-snap/index,name` | Shown | Routing & FX › Console snapshots |
| Load | `/-snap/load` | Edits: a backup scene first, the changes logged as one group, one Undo | Routing & FX › Console snapshots |
| Save, rename, delete | `/-snap/save,delete`, `/-snap/NN/name` | Edits (save over and delete ask first and can't be undone: the console doesn't show a slot's contents; rename is undoable) | Routing & FX › Console snapshots |
| Recall scope (safes) | `/-snap/NN/scope` (59 `+`/`-`, decoded from X AIR Edit) | Edits, by strip, FX slot and section | Routing & FX › Console snapshots, a slot's ⋯ › Recall scope |
| Church Hub's configurations (.scn) | `/node` | Edits (CH-324) | Mixers |

## Setup and preferences

| X AIR Edit | OSC | Church Hub | Where |
|---|---|---|---|
| Link preferences: preamp, EQ, dynamics, fader and mute | `/config/linkcfg/*` | Edits | Routing & FX › Preferences |
| Solo / monitor bus: level, source, trim, channel and bus mode, dim, dim level, mono, mute, dim on PFL | `/config/solo/*` | Edits | Routing & FX › Preferences |
| Clear solo | every `/-stat/solosw` | Edits | Mixer |
| Automix enable and lock X, Y | `/config/amixenable/*`, `amixlock/*` | Edits | Routing & FX › Preferences |
| Power-on mute, hard mute, DCA mute, play next | `/-prefs/ponmute,hardmute,dcamute,playnext` | Edits | Routing & FX › Preferences |
| RTA detector | `/-prefs/rta/det` | Edits | Routing & FX › Preferences |
| RTA decay | `/-prefs/rta/decay` | Edits (0.25-16 s; Verify its type) | Routing & FX › Preferences |
| MIDI (DIN and USB: receive, send, X-OSC, pass-through) | `/-prefs/midiconfig` | Edits | Routing & FX › Preferences |
| Clock rate, USB interface mode | `/-prefs/clockrate`, `usbifcmode` | Edits, after a warning: changing either drops the console's audio and Church Hub's USB recording | Routing & FX › Preferences |
| Key solo | `/-stat/keysolo` (OFF, channels, DCAs, buses, LR) | Shown by name (status only) | |
| Model (XR12, XR16, XR18, X18) | `/info` | In/Out shows that model's outs; Detail and Meters keep the XR18's 16 channels, which every model's engine has | |
| Mixer name | `/-prefs/name` | Edits, after a warning (other apps find the console by it) | Routing & FX › Preferences |
| LAN and Wi-Fi settings | `/-prefs/lan/*`, `ap/*`, `is/*`, `/-action/updnet` | **Left out** (shown): changing the network the app talks over cuts the connection mid-edit | Routing & FX › Preferences |
| USB recorder transport (XR12 and XR16) | `/-stat/tape/state` | Edits, on an XR12 or XR16 only (the XR18 has none) | Routing & FX › Preferences › Recorder |
| Initialise (factory reset) | `/-action/initall` | Edits behind the typed mixer name (mixing.setup); a backup scene first, one Undo restores the mix | Routing & FX › Preferences › Reset |
| X AIR Edit's own settings (Channel ON buttons, layouts, I/O preset files) | `/-localprefs/*`, the app's files | **Left out**: settings of that app, not of the console | |
| MIDI dump, firmware update | `/-action/mididump`, firmware over USB | **Left out**: not part of mixing | |

## Agent tools

Every edit above is also an MCP tool with its REST twin (`POST /api/mixing/tools/{name}`, in the OpenAPI spec), logged and undoable like the UI's: the strip tools (`mixing_gate`, `mixing_compressor`, `mixing_eq`, `mixing_channels`, `mixing_fx`, …), `mixing_strip_preset`, `mixing_copy_strip`, the `console_snapshot_*` tools, `console_initialise`, Listen and Clear solo, and `osc_set_parameter` for any raw address. Setup values need mixing.setup (`setupOfParam`).

## Meters `/meters/0..9`

| X AIR Edit | Bank | Church Hub | Where |
|---|---|---|---|
| Channels, buses, FX returns, main | 1 | Shown | Mixer strips |
| Gate and compressor gain reduction | 6 | Shown | Detail |
| RTA | 4 | Shown | Detail › EQ, Analyser |
| Inputs and USB in | 2 | Shown | Routing & FX › Meters |
| FX in/out | 3 | Shown (in and out; its 10 middle values are undocumented) | Routing & FX › Meters |
| Outputs (aux, main, Ultranet, USB, phones) | 5 | Shown | Routing & FX › Meters |
| Automix gain reduction | 7 | Shown | Routing & FX › Meters |
| DCAs | 8 | Shown | Mixer (DCA strips), Routing & FX › Meters |
| Single-channel detail | 0 | Not needed: banks 1 and 6 cover it | |
| Recorder (XR12, XR16) | 9 | Not needed: the transport shows its state | |

Meters stream only while a view that draws them is on screen and the window has focus (CH-259): Routing & FX › Meters subscribes to banks 2, 3, 5, 7 and 8 only while it is open, the Mixer view to bank 8 only while it shows. `/xremotenfb` is renewed every 8 s and meter subscriptions every 7 s, on the console's own timer.

## To verify on the church's XR18 (read only)

A read-only OSC script (queries only: no writes, no `/xremote`, no `/meters`) reads, outside services:
- which insert address answers, `insert/fxslot` or `insert/sel`;
- the gate mode and FX type numbers beside their names (the enum order);
- `/routing/main/01` against `/routing/main/01/src`, and the same for aux and USB outs;
- `/-prefs/rta/decay`, `/-stat/keysolo`, `/-stat/tape/state` and the snapshot fields' types;
- that the console takes a snapshot scope string written by Church Hub, and that `/-action/initall` leaves the network settings (a spare console only).
