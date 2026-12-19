import { setupNotesInEnglish } from './setupNotesInEnglish'
import { summarizeDiff } from './summarizeDiff'
import { summarizePlan } from './summarizePlan'
import type { ConsoleSetup } from './types'

/**
 * A setup as an agent reads it: what to tell the user first (warnings,
 * manual steps), a short plan and the diff as one line per strip. The whole
 * plan and the field-by-field diff come with verbose (the app's review).
 */
export function compactSetup(setup: ConsoleSetup) {
  return {
    setupId: setup.id,
    roomId: setup.roomId,
    status: setup.status,
    ...setupNotesInEnglish(setup),
    skipped: setup.skipped,
    plan: summarizePlan(setup.plan),
    ...(setup.plan.gains && { gains: setup.plan.gains }),
    diff: summarizeDiff(setup.diff.groups, setup.plan),
    more: 'verbose: true returns the whole plan (every EQ band, gate, compressor, send and why) and the diff field by field; console_setup_get returns the saved setup.',
  }
}
