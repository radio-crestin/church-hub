---
description: Organise the console for a service on X32/X Air - channel names, colours, stereo links, panning, a balanced static mix, DCA and mute groups. Use when setting up a new console layout, building the rough mix, or grouping channels.
argument-hint: "[what to organise, e.g. 'name and colour from input list' or 'DCAs for band']"
---

# Channels: layout, balance, groups

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

A console you can read at a glance is a console you can mix fast, even for a volunteer on a Sunday. Lay it out like the stage, then build the balance from the foundation up.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its mics, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Vocals:** before changing a singer's channel, `vocal_blend_context` (who sings on it, their voice, the sound notes about them; `sound_notes_get` for more): what the person wrote wins. Write each change and its reason with `sound_note_add` (kind "changed"). To blend all the singers, run the `vocal-blend` playbook if `list_playbooks` has it.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind the layout (order, monitors, subgroups, FX, DCAs) are in `mixing-reference`.

## Start from what is on stage

The room memory lists the mics and who plays or sings on each (else ask for the input list and save it there): name and colour channels after them ("Kick in", "Vox Ana", "Pulpit"), and point out channels whose name and what the memory says disagree. When a mic moves to another channel, update the room memory too, so later sessions find it.

## Whole console

To set up or reorganise the whole console (channel order, names, colours, monitor mixes, subgroups, FX rack, DCAs, mute groups, starting EQ and dynamics per source), run the `console-setup` playbook if `list_playbooks` has it, step by step with these tools and `playbook_progress` at each step. A planner that proposes the whole layout in one go is not in Church Hub yet: propose it yourself, family by family, from `mixing-reference`, and show each batch before applying it.

## Singers, the band and songs

How a singer, the band or a song should sound lives in **sound notes**: the person's "heard" and "wanted" in their words, your "changed" with the reason (`sound_notes_get`, `sound_note_add`, `sound_note_update`, `sound_note_delete`). Read them before touching a vocal channel (`vocal_blend_context` has everything in one call); what the person wrote wins.

## Workflow

1. `osc_get_state` (all strips, or `section` `ch` and `dca`) and show the person the current input list: number, name, colour, meter activity. Ask for the input list if names are missing.
2. Before a full re-layout, note the state now (whole-console snapshots come later): every change is still in the change log.
3. Name, colour, link, pan in batches of one family at a time (`mixing_channels`, or `osc_set_parameter` with `params`); confirm each batch. Remember one change set every 10 s.

## Names and colours

`config/name` up to 12 characters, the musician or instrument ("Kick In", "Vox Anna", "Pulpit"). One colour per family so the eye finds groups:

| Family | Colour |
|---|---|
| Drums | `"RD"` |
| Bass | `"MG"` |
| Guitars | `"YE"` |
| Keys | `"GN"` |
| Lead vocals, speech | `"CY"` |
| Backing vocals, choir | `"BL"` |
| Playback, talkback, spare | `"WH"` |
| FX returns | inverted variants (`"CYi"`) |

## Stereo links

Link stereo sources (keys L/R, playback, the overhead pair) with `/config/chlink/1-2` etc. (odd-even pairs only) `"ON"`. Linking makes the pair share processing: check the odd channel's settings are the ones you want first.

## Panning (seen from the congregation)

- Centre: kick, snare, bass, lead vocal, speech.
- Overheads L/R ±60…±100 (`mix/pan`); toms where they sit in the overhead image. From the congregation, right-handed kit: hi-hat +30…+50, rack toms +30 and 0, floor tom −50. The drummer's view mirrors it; agree on one view with the person.
- Two guitars: ±40…±80, opposite sides. One guitar and keys: guitar −30, keys +30.
- Backing vocals spread ±20…±50. Stereo keys or playback: hard L/R if the hall is narrow enough; ±60 in wide halls so the side pews hear both.
- In a mono-ish system or a long, narrow hall, pan less: anything extreme is lost to half the congregation.

## A first static mix

1. On a new mix only (never during a service): channel faders down, main at 0 dB. Church Hub refuses an agent's move of more than 10 dB, so bring faders up in steps.
2. Bring up in order: the lead vocal (or the preacher) to about −5 dB on the fader, then kick and bass around it, snare, the rest of the kit, chordal instruments, backing vocals and choir, FX last. Faders in 2–3 dB steps.
3. Check that the main meter peaks around −10…−6 dBFS. Faders end between −10 and 0 dB; one way down near −30 means its gain is too high (`mixing-input`).

## DCAs and mute groups

- DCAs control levels without touching the audio path (processing and sends stay put): Drums, Bass, Guitars, Keys, Vocals, Choir, FX, Playback, Speech. Name them: `/dca/1/config/name` "Drums".
- Assign with the channel's `grp/dca` bitmap: DCA 1 = 1, DCA 2 = 2, DCA 3 = 4, DCA 4 = 8 (X32 also 16, 32, 64, 128). Read the current value and add your bit; don't overwrite other assignments.
- Mute groups (`grp/mute` bitmap, switched by `/config/mute/1`…): "All FX" (mute reverbs for the sermon and prayer), "Band" (between songs), "Stage mics". Switching a mute group is a live action: confirm first.

## Verify and roll back

- `osc_get_state` again and show the person the new layout as a table. Meters: every named channel shows signal on the right source.
- Undo single moves with `osc_undo_change` (change ids from `osc_list_changes`), newest first; a whole re-layout comes back the same way, change by change, until whole-console snapshots land.
