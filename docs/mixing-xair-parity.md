# X AIR Edit parity: what Church Hub edits on an X Air console

Every screen and parameter of Behringer's X AIR Edit (XR12, XR16, XR18, X18), its OSC address, and what Church Hub's Mixing does with it (CH-323).
The protocol reference is Behringer's `Parameters.txt` for firmware 1.14 and Patrick-Gilles Maillot's X Air tools; the driver's catalogue is `app/packages/mixer-osc/src/drivers/xair/`.

Status:
- **Edits**: Church Hub's UI edits it today.
- **Hidden**: the driver has it and `POST /api/mixing/apply` writes it, but the UI only shows it under a device's "Show every parameter", read-only, or not at all.
- **Missing**: neither the UI nor the driver has it.
- **Left out**: deliberately not offered, with the reason.

Every write goes through `POST /api/mixing/apply` and the change log (Undo), and the driver reads the value back after writing it.

## Channels `/ch/01..16`, Aux in `/rtn/aux`, FX returns `/rtn/1..4`

| X AIR Edit | OSC | Today | Plan |
|---|---|---|---|
| Name | `config/name` (16 chars) | Hidden (planner only) | Setup device: type it |
| Colour (16, normal or inverted) | `config/color` 0-15 | Hidden (planner only) | Setup device: swatches |
| Icon | none on X Air (X AIR Edit keeps it in the app) | n/a | Church Hub's own strip icon stays |
| Source | `config/insrc` 0-18 (In 1-16, L, R, off) | Hidden | Setup device: source select |
| USB return source and switch | `config/rtnsrc`, `preamp/rtnsw`, `preamp/rtntrim` | Hidden (Show every parameter) | Setup device |
| Gain, phantom | `/headamp/01..24/gain`, `phantom` | Edits | |
| Polarity, low cut on, frequency | `preamp/invert`, `hpon`, `hpf` | Edits | |
| Stereo link | `/config/chlink/1-2..15-16` | Hidden (planner only) | Setup device: Link with ch n |
| Gate: on, mode, threshold, range, attack, hold, release | `gate/*` | Edits | Check the mode order on the XR18 |
| Gate key source and filter | `gate/keysrc`, `gate/filter/on,type,f` | Hidden | Gate device: Sidechain row |
| Compressor: on, mode, ratio, threshold, knee, gain, attack, release, mix | `dyn/*` | Edits | |
| Compressor detector, envelope, hold, auto, key source, filter | `dyn/det,env,hold,auto,keysrc,filter/*` | Hidden | Compressor device: More row |
| EQ on, 4 bands (type, frequency, gain, Q), RTA under the curve | `eq/on`, `eq/1..4/type,f,g,q` | Edits | |
| Insert on, FX slot | `insert/on`, `insert/fxslot` | Edits, but the driver writes `insert/sel` | Fix the address to `fxslot` (every X Air reference) |
| Sends 1-10: level | `mix/01..10/level` | Edits | |
| Sends: tap (pre/post), pan on linked buses, group | `mix/NN/tap`, `pan`, `grpon` | Hidden | Sends device: tap and pan inline |
| Fader, mute, pan, to main LR | `mix/fader,on,pan,lr` | Edits fader, mute, pan; `lr` hidden | Strip: "To main" switch in Setup |
| DCA membership | `grp/dca` (4 bits) | Display only | Setup device: DCA 1-4 chips |
| Mute group membership | `grp/mute` (4 bits) | Missing in the UI | Setup device: Mute group 1-4 chips |
| Automix group, weight | `automix/group`, `weight` | Hidden | Setup device (channels only) |
| Solo | `/-stat/solosw/01..54` | Listen (exclusive, safety-checked) | Keep Listen; add Clear solo and the solo settings |

## Buses `/bus/1..6`, FX sends `/fxsend/1..4`, Main `/lr`

| X AIR Edit | OSC | Today | Plan |
|---|---|---|---|
| Name, colour | `config/name,color` | Hidden | Setup device |
| Bus link | `/config/buslink/1-2,3-4,5-6` | Hidden (planner only) | Setup device |
| Compressor (with key source on buses) | `dyn/*` | Edits | |
| Insert | `insert/on`, `insert/fxslot` | Edits (same address bug) | Fix |
| EQ mode PEQ / GEQ / TEQ, 6 bands | `eq/mode`, `eq/1..6/*` | Edits PEQ | |
| 31-band graphic EQ | `geq/20 .. geq/20k` | Note only, no editor | GEQ device: 31 faders, flat, from curve |
| Fader, mute, pan, to main | `mix/*` | Edits fader, mute, pan | `lr` in Setup |
| DCA and mute groups (buses) | `grp/dca,mute` | Display only | Setup device |

## DCAs `/dca/1..4`, mute groups `/config/mute/1..4`

| X AIR Edit | OSC | Today | Plan |
|---|---|---|---|
| DCA fader, mute | `/dca/N/fader,on` | Edits | |
| DCA name, colour | `/dca/N/config/name,color` | Hidden | Setup device on the DCA strip |
| Mute group master mutes | `/config/mute/1..4` | Missing in the UI | Mixer view: four mute-group buttons |

## Effects `/fx/1..4`

| X AIR Edit | OSC | Today | Plan |
|---|---|---|---|
| FX type (61: reverbs, delays, modulation, pitch, GEQ/TEQ, dynamics, amp, exciter, …) | `/fx/N/type` 0-60 | Edits only on an insert | FX device on the FX return strip and in Console › Effects; check the type order on the XR18 |
| Every FX parameter, in its own units | `/fx/N/par/01..64` | Edits the first 6 on an insert; the rest Hidden | Every parameter, grouped as X AIR Edit shows it; graphic faders for GEQ/TEQ types |
| Used as insert or send | `/fx/N/insert` | Hidden | Shown on the FX device |
| FX send level and mute | `/fxsend/N/mix/fader,on` | Edits | |

## In/Out (routing)

| X AIR Edit | OSC | Today | Plan |
|---|---|---|---|
| Main out source | `/routing/main/01..02/src` | Missing (the driver has only `/routing/main/NN`) | Console › In/Out |
| Aux outs 1-6: source and tap | `/routing/aux/01..06/src,pos` | Written by features (monitor stream), no editor | Console › In/Out |
| Ultranet (P16) 1-16: source and tap | `/routing/p16/01..16/src,pos` | Hidden | Console › In/Out (XR18) |
| USB sends 1-18: source and tap | `/routing/usb/01..18/src,pos` | Written by Recordings, no editor | Console › In/Out; shows which Church Hub feature uses a route |
| USB returns per channel | `config/rtnsrc`, `preamp/rtnsw` | Hidden | Setup device and Console › In/Out |
| USB interface mode (XR18) | `/-prefs/usbifcmode` | Hidden | Console › Preferences |

## Console snapshots `/-snap`

| X AIR Edit | OSC | Today | Plan |
|---|---|---|---|
| 64 snapshots: names | `/-snap/01..64/name` | Missing | Console › Snapshots list |
| Load, save, delete, rename | `/-snap/load,save,delete,name,index` | The driver has them behind `confirm`; no UI | Load (Church Hub saves a backup scene first, so it can be undone), save, rename, delete |
| Safes (scope) | `/-snap/NN/scope` | Hidden | Per snapshot: what loading it recalls |
| Church Hub's own scenes (.scn) | `/node` | Edits (Scenes) | |

## Setup and preferences

| X AIR Edit | OSC | Today | Plan |
|---|---|---|---|
| Link preferences: preamp, EQ, dynamics, fader and mute | `/config/linkcfg/*` | Hidden | Console › Preferences |
| Solo / monitor bus: level, source, trim, channel and bus mode, dim, dim level, mono, mute, dim on PFL | `/config/solo/*` | Hidden | Console › Preferences, plus a Clear solo button (`/-action/clearsolo`) |
| Automix enable and lock X, Y | `/config/amixenable/*`, `amixlock/*` | Hidden | Console › Preferences |
| Console name, clock rate, power-on mute, hard mute, DCA mute, play next | `/-prefs/*` | Hidden | Console › Preferences |
| RTA detector and decay | `/-prefs/rta/det`, `/-prefs/rta/decay` | det hidden; decay missing | Console › Preferences (add `decay`) |
| Key solo | `/-stat/keysolo` 0-39 | Wrong type (on/off) | Fix the type |
| USB recorder transport (XR12 and XR16 only) | `/-stat/tape/state` 0-6 | 5 of 7 states | Fix; a transport row only on XR12/16 |
| Model (XR12, XR16, XR18, X18) | `/info` | Always the XR18's layout | Read the model and show only its channels, outs and Ultranet |
| LAN and Wi-Fi settings | `/-prefs/lan/*`, `ap/*`, `is/*`, `/-action/updnet` | Mode only | **Left out**: changing the network the app talks over cuts the connection mid-edit; shown read-only |
| Initialise (factory reset) | `/-action/initall` | Hidden behind confirm | **Left out**: wipes the console; done on the console itself |
| MIDI dump, firmware update | `/-action/mididump`, firmware over USB | Missing | **Left out**: not part of mixing |

## Meters `/meters/0..9`

| X AIR Edit | Bank | Today | Plan |
|---|---|---|---|
| Channel, buses, FX returns, main | 1 | Edits (strip meters) | |
| Gate and compressor gain reduction | 6 | Shown | |
| RTA | 4 | Shown (EQ, Analyser) | |
| Inputs and USB in | 2 | Missing | Console › Meters |
| FX in/out | 3 | Missing | FX device and Console › Meters |
| Outputs (aux, main, Ultranet, USB, phones) | 5 | Missing | Console › Meters and In/Out |
| Automix gain reduction | 7 | Missing | Setup device (automix) |
| DCAs | 8 | Missing | DCA strips |
| Single-channel detail | 0 | Missing | Not needed: banks 1 and 6 cover it |

Meters stream only while a view that draws them is on screen and the window has focus (CH-259); `/xremotenfb` is renewed every 8 s and meter subscriptions every 7 s, on the console's own timer.
