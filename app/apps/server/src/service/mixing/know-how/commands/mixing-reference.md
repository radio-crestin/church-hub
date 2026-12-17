---
description: Why a seasoned engineer sets a church's console up the way they do (channel order, gain targets, high-pass, EQ, gates, compressors, pans, monitors, subgroups, FX, DCAs, mute groups, outputs), with the starting value per source. Open it before setting up a console or when the person asks why.
argument-hint: "[question, e.g. 'why pre-fader monitors' or 'backing vocal compressor']"
---

# Mixing reference: the reasons behind a console setup

What it is: the rules a seasoned engineer applies when setting up a console, with the reasoning; the `console-setup` playbook (if `list_playbooks` has it) follows them.
When to open it: before setting up or reorganising a console, when the person asks "why", and from the other `mixing-*` prompts instead of repeating these rules.

Follow Church Hub's mixing instructions: session, method, safety, values.

Question: $ARGUMENTS

These are starting points. The line check and the soundcheck move them; what the ears and the meters say wins.

## Channel order, names and colours
- **Order: drums, bass, guitars, keys, playback, vocals, speech.** Every engineer expects the kit on the left and the voices on the right, so any volunteer can mix the service and the most-ridden faders (vocals, the pulpit) sit together. A channel's source can be re-patched (X32 `/ch/NN/config/source`, X Air `/ch/NN/config/insrc`) so the order is right without re-plugging; ask first, it is routing. On X Air the preamp belongs to the input, so its gain and phantom move with it.
- **Stereo sources on an odd/even pair, linked** (overheads, keys, tracks): one fader, one EQ, panned hard left/right.
- **Names (12 characters) and one colour per family** make a strange console readable at a glance: drums red, bass magenta, guitars yellow, keys green, playback white, lead vocals and speech cyan, backing vocals and choir blue, FX returns blue; monitor buses inverted yellow, subgroups their family's colour inverted.
- **A channel freed by a re-patch** is blanked and muted, so no source plays twice.

## Gain: a target, never blind
Set preamp gain so a source's loudest playing peaks at **−18 to −12 dBFS** (playback and click at −12 to −6: mastered line level). That leaves 12–18 dB of headroom for the moment the band plays harder or the preacher raises their voice. Never set gain or phantom blind: do it with the source playing (`mixing-input`, the `line-check` playbook).

## Per source
High-pass: why the cut-off sits there. EQ: corrective moves only (cuts first; small boosts for what the source needs to cut through). Gate: only where it helps. Compressor: ratio, attack / release, and why; drums use a peak detector (fast transients), everything else RMS (follows loudness the way the ear does).

| Source | High-pass | EQ start | Gate | Compressor | Pan |
|---|---|---|---|---|---|
| kick | 35 Hz: below the drum is only rumble | −4 dB @ 380 Hz (box), +3 dB @ 3.5 kHz (beater) | expander, range 18 dB: keeps bass amp and toms out without chopping the decay | 4:1, 15 ms / 80 ms: after the click, back before the next hit | centre |
| snare | 80 Hz: the kick owns the lows | −3 dB @ 600 Hz (ring), +2 dB @ 5 kHz (crack) | none: a gate eats ghost notes | 4:1, 8 ms / 100 ms: evens ghost notes and rim shots | centre |
| hihat | 250 Hz: only the cymbal matters | −2 dB @ 1 kHz (clang) | none | none: it would pump with the snare bleed | 35 right (seen from the congregation) |
| tom | 60 Hz: keeps the kick out | −4 dB @ 400 Hz (box), +2 dB @ 4 kHz (attack) | gate, range 30 dB: idle tom mics ring and muddy the kit | 3:1, 10 ms / 120 ms | rack right → floor left |
| overhead | 150 Hz: live overheads are cymbals | −2 dB @ 400 Hz (wash) | none | none | stereo, hard L/R |
| drum-room | 80 Hz | −3 dB @ 300 Hz | none | 7:1, 20 ms / 200 ms: size without level | centre |
| percussion | 100 Hz | flat | none | none | where it stands |
| bass | 35 Hz: subsonic energy eats headroom | −3 dB @ 250 Hz (mud vs kick), +2 dB @ 800 Hz (growl) | none | 4:1, 20 ms / 150 ms: a steady low end | centre: lows belong in the middle |
| electric-guitar | 100 Hz: cab thump | −2 dB @ 300 Hz, −2 dB @ 3.5 kHz (fizz) | none | none: a driven amp is compressed already | two guitars ±40 |
| acoustic-guitar | 100 Hz: body boom | −3 dB @ 200 Hz, +2 dB @ 5 kHz | none | 3:1, 15 ms / 150 ms: strumming peaks | where it stands |
| keys | 50 Hz: left hand fights the bass | −2 dB @ 300 Hz | none | none: already even | stereo, hard L/R |
| piano | 70 Hz: lid and pedal thumps | −2 dB @ 250 Hz | none | none | stereo when two mics |
| organ | 40 Hz, or off for the pedals | flat; −2 dB @ 2–3 kHz if it covers the singers | none | none | stereo or centre |
| playback | off: mastered audio | flat | none | none | stereo |
| click | off | flat | none | none | in-ears only, never in the hall |
| lead-vocal | 100 Hz: proximity boom, handling noise | −3 dB @ 300 Hz (mud), +1 dB shelf @ 10 kHz (air) | none | 3:1, 10 ms / 100 ms: 3–6 dB keeps the voice on top | centre |
| backing-vocal | 150 Hz: less body, don't crowd the lead | −3 dB @ 350 Hz, −2 dB @ 3 kHz (behind the lead's presence) | none | 4:1, 5 ms / 80 ms: firmer, so the blend stays even | spread ±30, ±40 |
| choir (area mics) | 120–150 Hz: stage rumble and the band's low end | −2 dB @ 300 Hz | none | none, or 2:1 gentle | spread with the choir |
| speech (pulpit, preacher) | 120 Hz: no low end, less feedback | −3 dB @ 250 Hz, +2 dB @ 3 kHz | none | 3:1, 10 ms / 120 ms | centre |
| other | 80 Hz: safe for an unknown source | flat | none | none | centre |

**The mic first.** A mic's own curve colours the source: keep a vocal mic's presence peak, and expect feedback to ring first there. What mic is on each channel belongs in the room memory.

**De-esser** on the lead vocals (X32: a dual de-esser in an insert slot, one side per singer): the compressor and the presence boost bring "s" sounds up. X Air has no spare slot: cut 6–8 kHz by 2 dB if a voice is sibilant.

## Panning: the stage as the congregation sees it
- A source sits where it stands, **no further than ±60** for a mono source, so both sides of the hall hear it.
- Kick, snare, bass, lead vocal and speech in the centre: they carry the song, the word and the low end.
- Drums from the congregation: hi-hat and rack toms right, floor tom left (a right-handed drummer faces you).

## Monitors: pre-fader, one mix per performer
- **Pre-fader** so riding a channel for the hall never changes what a performer hears.
- **Wedges** start with the performer's own input at −5 dB and the lead vocal at −10, nothing else: performers ask for more, and fewer sources in a wedge means more gain before feedback.
- **In-ears** are stereo (two linked buses, sends follow the channel pan) and get the whole band low (−20) as a bed, their own input at −5, the lead vocal at −8, the click at −10, a little vocal plate (−15) so the singer hears space.
- **When buses run out**, in-ears go mono before anyone loses a mix.
- **Every monitor bus has a limiter** (10:1, −6 dB, 1 ms): it protects ears and wedge drivers from a dropped mic.
- **A graphic EQ per wedge** (X32 insert slots, dual GEQ: one side per wedge) to notch what rings during the ring-out; in-ears don't feed back, so they don't get one.
- **Buses already wired to a wedge or in-ear** keep their place and their EQ.

## Subgroups (X32)
- **Drums** (stereo, from 3 drum sources), **Lead Vox**, **BGV** (stereo, from 2 backing vocals or the choir), **Instruments** (stereo, from 3 sources), in that priority, while buses last.
- Channels send at the group tap (post-fader, unity) and leave the main mix: they reach it only through the bus, so the bus compressor (2:1, slow attack, glue) and fader act on the whole group.
- Subgroups start on an odd bus: on X32 a send pair shares one tap, so a monitor (pre) and a group must never share a pair.
- X Air buses can't sum into the main mix: there, DCAs do the grouping.

## FX: post-fader sends, filtered returns
- **Sends are post-fader** so the effect follows the channel: pull the vocal down and its reverb goes with it.
- **The effect is 100 % wet**; the dry sound comes from the channel.
- **Return EQ:** low cut at 120–200 Hz (a reverb's low end is mud) and high cut at 6–9 kHz (a darker return sits behind the dry sound).
- **Returns are named, at unity**, never sent to an FX bus (a loop), in the FX DCA and the FX mute group.
- **The spoken word stays dry**: no reverb or delay on the pulpit.

| Slot | Effect | Starting values | Who sends |
|---|---|---|---|
| FX1 | Vox Plate (PLAT) | pre-delay 40 ms, decay 1.6 s: the words stay dry before the tail | vocals −10 / −12, acoustic −18 |
| FX2 | Drum Room (AMBI) | pre-delay 5 ms, decay 0.8 s: a room, not a wash | snare −12, toms −10, percussion −15 |
| FX3 | Vox Delay (DLY) | quarter note (375 ms without a tempo), feedback 25 %, filtered 200 Hz–6 kHz: tap it per song | lead vocal −16 |
| FX4 | Hall (HALL) | pre-delay 25 ms, decay 2.2 s | keys −20, piano −18, choir −15 |

X32 feeds FX1–4 from buses 13–16 (its default FX sources) and keeps slots 5–8 for inserts (wedge GEQs, the de-esser). X Air feeds FX1–4 from its own FX sends; its FX4 can become the lead wedge's GEQ when there are wedges (inserted by hand in X Air Edit).

## DCAs and mute groups
- **DCAs** move groups of faders without touching the sends: X32 Drums, Bass, Guitars, Keys, Lead Vox, BGV/Choir, FX, Playback; X Air (4) Vocals, Drums, Band, FX. Only groups with members are made. The click is never on a DCA.
- **Mute groups:** FX (kill every reverb for the sermon, prayer and between songs), Band (the stage goes quiet while playback and the pulpit stay up), Playback. A setup never engages a mute group by itself.

## Outputs
- **Main limiter for protection only** (20:1 at −3 dB, 1 ms): it should never work during the service; it catches a dropped mic or a feedback burst before the amps and speakers do.
- **Main and monitor EQ stay as they are**: that is where the hall's tuning (`room-measure`) lives.
- **Matrices (X32)** feed fills, delay speakers, the foyer and the livestream from the main mix, so delay and EQ for a fill go on its matrix, not on the main.
- **Faders and mutes stay where they are** when setting up: the setup changes no level the congregation hears. In Church Hub the main and the preacher's channel are protected anyway.

## Within each model's limits
| | X32 / M32 (and the practice mixer) | X Air (XR18/16/12, MR18) |
|---|---|---|
| Channels | 32, re-patchable | 16 (XR18), re-patchable (any channel takes any input) |
| Buses | 16: monitors, subgroups 9–12ish, FX 13–16 | 6: monitors only |
| FX | 4 send + 4 insert slots | 4 (send, or one insert by hand) |
| DCAs / mute groups | 8 / 6 | 4 / 4 |
| Matrices | 6 | none |

## Words people use
People mix languages and stage slang. Romanian: *gresie* ceramic tile, *faianță* wall tile, *rigips* drywall, *parchet* wood floor, *covor* carpet, *mochetă* fitted carpet, *perdea* curtain, *geam* window, *tavan* ceiling, *perete* wall; *sală* hall, *amvon* pulpit, *scenă* stage, *tineri* youth, *cor* choir, *boxe* speakers, *monitor/retur* wedge, *mixer/pupitru* desk, *microfon* mic, *fantomă* phantom power, *predică* sermon, *rugăciune* prayer, *cântare* song. Not sure: ask.

## Applying to a live console
Show the plan family by family (`map_highlight`) and ask before anything changes; never during a service. Every change goes into the change log and can be undone one by one (`osc-undo`); whole-console snapshots to save the result and go back to come later.
