import { bold } from './bold'
import type { SentenceContext } from './sentenceContext'
import type { AutomationRun } from '../types'

/** Why an automation acted: "Sermon came on."; empty when what it did says enough. */
export function runCause(
  { cause, type }: AutomationRun,
  { sceneName, t }: SentenceContext,
): string {
  switch (cause.kind) {
    case 'scene':
      return t('automations:did.cause.scene', {
        scene: bold(sceneName(cause.scene)),
      })
    case 'song':
      return t('automations:did.cause.song', { title: bold(cause.title) })
    case 'content':
      return t(`automations:did.contentCause.${cause.content}`)
    default:
      // A backup or the songs' update: what was done, and when, is all of it.
      if (type === 'background') return ''
      return t(`automations:did.cause.${cause.kind}`)
  }
}
