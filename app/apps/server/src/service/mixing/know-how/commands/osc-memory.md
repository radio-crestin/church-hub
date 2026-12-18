---
description: Read and add to the agent, console and room memory - the church's preferences, this console's quirks and layout, the hall, its speakers, mics and who plays. Use at the start and end of every session, or when the person asks what is remembered.
argument-hint: "[what to read or remember, e.g. 'what do you know about this hall' or 'remember: no gates on vocals']"
---

# Memory

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Every session starts from what earlier sessions learned and ends by adding to it. Three plain markdown memories hold it (the person sees and edits them in Mixing › Settings):
- **Agent memory** (`agent_memory_get`): how this church likes it mixed, the person's preferences, habits and rules for you.
- **Console memory** (`device_memory_get`), one per saved console: its model, firmware, address and layout, and observations about this unit (firmware quirks, broken or noisy channels and preamps, FX slots in use, what works and what doesn't).
- **Room memory** (`room_memory_get`): the hall, its sound, speakers, mic positions and what each mic picks up, who plays and sings (line-up, input list), and observations (feedback frequencies found, how a singer sounds best, what worked, what to avoid).

## Rules

1. **First, before changing anything:** call `agent_memory_get`, `device_memory_get` and `room_memory_get` and follow them; rows under **Pinned** matter most. Ask the person when one disagrees with what you find.
2. **Last, before you finish:** add each new finding as one row with `agent_memory_add_observation` (a preference or rule the person stated), `device_memory_add_observation` (about the console) or `room_memory_add_observation` (the hall, its speakers, mics and who plays): specific and self-contained, e.g. "2.5 kHz rings in the pulpit wedge with the SM58 at centre; fixed by aiming the wedge into the mic's null". When a finding makes one of your older rows untrue, pass `replaces` with part of that row: it moves to History verbatim.
3. **The person's edits win.** They edit, delete, pin and move any row and may rewrite a summary section in the app. Never re-add what they removed or changed, and don't replace their rows; if you disagree, add a new observation saying why.
4. **Re-read when told.** The person may change a memory while you work: a tool result that says so means call that memory's get again and follow it before you go on.
5. **Don't write what the summary sections already say:** they are generated from saved data (the layout from the console), so change the data instead.
6. `memory_add`, `memory_change_row`, `memory_reset_section` and `memory_save` are the app's, for the person's own edits: not yours.

How a singer or the band sounds, and what the person wants of it, goes in sound notes (`sound_note_add`), not the memory.

When the person asks what is remembered, read the three and summarise what matters for today's service; when they say "remember …", save it to the memory it belongs to and say which.
