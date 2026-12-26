# Automations: everything Church Hub does by itself

One list of every automation, with one switch each, a pause per group and one history. The page is `features/automations` in the client.

## Two kinds

- **Made on the page**: what a mixer is set to while an OBS scene is on air, while a song is on screen, or always (`mixer/`). Kept in `mixer_automations`.
- **Kept where they always were**: the scene for each kind of content, YouTube, a presentation's start, a backup… Each has a **provider** (`providers/`) that lists them and turns them on or off in their own settings, so there is one place for each and nothing to keep in step. A new kind of automation: one more provider, its `what` in `list/types.ts`, and its sentence in the client.

Everything here is this computer's: never synced.

## The gate (`gate/`)

`mayRun(type, key)` is asked at the moment an automation would act: its group isn't paused (`automations_paused`), nor is it switched off (`automations_off`, for those without a switch of their own). Both settings change only through `/api/automations`. A key may go off before it is set up (`mayComeLater`): what the page saves as off never runs in between. A provider marked `keepsRunning` isn't stopped by a pause: something else does it (YouTube), a service depends on it (the stream's upload, the sync), or it answers what a person just pressed.

## A mixer's automations (`mixer/`)

`followMixers(cause)` runs when the scene changes, a song goes on or off the screen, an automation is edited or the mixer connects: events only, nothing is polled. For each mixer that answers (`drivers/`), one step:

1. `activeAutomations`: those on, for this mixer, whose scene or song is on now.
2. `wantedValues`: one value per setting. A song wins over a scene, a scene over `always`, of two alike the newer (`problems/mixerClashes` tells people).
3. `planStep`: what to write. A value is written **once, when its moment comes**; what a hand moves in between stays. When its scene or song ends it goes back to the normal mix, or to what the mixer had before, but only if the mixer still has what the automation set: moved by hand, it is left alone.
4. One tracked change group (`source: automation`, `userRule`), and a line in the history that Undo takes back.

The mixer's setup (routing, +48V, its own settings) is never an automation's. An automation without a mixer (`null`) is for whichever console is connected: what Mixer › Slujbă's mixes did before v0.1.120, moved here by `move-mix-layers-into-automations.ts`.

**Trying** one (`try/`) writes its values for 30 seconds, then puts the mixer back, but for what was moved meanwhile; a scene or song that comes on ends the try first. Steps and tries take turns (`inTurn`).

## Who may what

A kind is seen and changed with the permissions its own settings ask for (`view`, `change`); backups and the sync only on this computer (`onlyHere`). Mixer automations need `mixing.control`. An AI agent on this computer looks and previews only: what it saved would move the mixer later, past the limits an agent mixes within.
