import { bold } from './bold'
import { mixerRunResult } from './mixerRunResult'
import type { SentenceContext } from './sentenceContext'
import type { AutomationRun } from '../types'

/** What the work in the background did, by its automation. */
const DONE: Record<string, string> = {
  songUpdates: 'songUpdates',
  'backup:drive': 'driveBackup',
  'backup:cloud': 'cloudBackup',
}

/** What an automation did, and what it left or couldn't do. */
export function runResult(
  { automations, result }: AutomationRun,
  context: SentenceContext,
): { did: string[]; notes: string[] } {
  const { sceneName, t } = context
  const say = (key: string, words?: Record<string, unknown>) =>
    t(`automations:did.${key}`, words)
  switch (result.kind) {
    case 'mixer':
      return mixerRunResult(result, context)
    case 'sceneSwitched':
      return {
        did: [say('sceneSwitched', { scene: bold(sceneName(result.scene)) })],
        notes: [],
      }
    case 'presentationStarted':
    case 'presentationStopped':
      return {
        did: [say(result.kind, { title: bold(result.title) })],
        notes: [],
      }
    case 'done':
      return { did: [say(DONE[automations[0] ?? ''] ?? 'done')], notes: [] }
    case 'failed':
      return { did: [], notes: [say('failed')] }
  }
}
