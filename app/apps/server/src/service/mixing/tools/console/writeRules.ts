/** What every write tool tells an agent about the rules its writes pass. */
export const WRITE_RULES =
  'Every change is logged with your name and `reason`, and can be undone (osc_undo_change). ' +
  "Your writes pass the safety rules: you can't mute or lower the main mix or the preacher's channel; " +
  'a level moves at most 10 dB from what the console has, in one change; ' +
  'at most one change set every 10 s, so send what belongs together in one call; ' +
  'a parameter the operator moved (on the desk, in X32-Edit or X Air Edit, or in Church Hub) is theirs and locked until they resume it. ' +
  'What a rule held back comes back in `skipped` with its reason (protected, step_too_large, rate_limited, locked); ' +
  "`failed` is a value the console refused (the ones after it weren't written). " +
  'Returns the change set: `groupId` (undo it whole), `applied` (each before → after), `skipped`, `failed`.'
