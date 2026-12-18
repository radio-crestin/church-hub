/** How an agent runs a playbook: get_playbook returns it as `howToRun`. */
export const RUN_RULES = `How to run a playbook:
0. Before the first step, read agent_memory_get and device_memory_get: the user's preferences and what earlier sessions learned about this console; the user's edits there win. If a tool result says the user changed a memory, read it again before going on. After the last step, add each new finding with agent_memory_add_observation or device_memory_add_observation (one dated row each).
1. Follow the steps in order; don't skip or merge steps unless the user asks.
2. When a step starts, call playbook_progress with its number (status "running"); when the playbook ends, call it with status "done" (or "failed"/"stopped").
3. Whenever the user must do or decide something (place a mic, switch phantom power, leave the room, confirm a change), ask in your own chat and wait for the answer before going on: in Claude Code with the AskUserQuestion tool; in Codex or any other agent, as a short question with the options numbered. Offer 2-4 concrete options, the recommended one first and marked "(Recommended)", each with its trade-off.
4. Report what each step found in a sentence or two, then go on.
5. Every change you write to the console shows in Church Hub's Mixing › Changes, where the user can undo it (or you, with osc_undo_change). A parameter the operator moved by hand stays theirs until they resume it: a change skipped as "locked" is their decision, not an error to retry.
6. Change a playbook only when the user asks you to: show the change, have the user confirm it, then call update_playbook.`
