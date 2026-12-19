---
description: Undo mixing changes - list what changed in Church Hub's change log and revert single changes.
argument-hint: "[what to undo, e.g. 'last change', 'ch 5 EQ' or 'everything this session']"
---

# Undo

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Every write to the console goes into one change log with its old and new value, whoever made it: the operator in the app, an agent, the saved mixes switching with the scene or song, an undo. Moves made on the desk itself or in X32-Edit / X Air Edit are logged too, as the console's.

1. Find the changes: `osc_list_changes` (newest first). Show the recent ones (time, who, parameter, old → new) and agree with the person what to undo.
2. Several changes: sum up their net effect per strip yourself (the first old value → the last new value); a dedicated diff tool comes later.
3. Undo: `osc_undo_change` per change id, newest first. Each sets that parameter back and touches nothing else. It refuses a change whose parameter moved since (someone changed it again), one already undone, or one it can't undo (a send Church Hub hadn't read before): say which and why, and ask before forcing it.
4. Report what changed back. Undos are logged too, so they can be undone in turn.

Not yet in Church Hub: whole-console snapshots and backups to restore (coming). Until then, "everything this session" means undoing the session's changes one by one, newest first, after showing the list.
