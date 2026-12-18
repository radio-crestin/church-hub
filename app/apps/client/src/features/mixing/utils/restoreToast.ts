import type { TFunction } from 'i18next'

import { setupKinds } from './setupKinds'
import type { RestoreResult } from '../types'

/** The sentences one kind of step back says, each with what it names (`name`, `time`) filled in. */
export interface RestoreTexts {
  /** The mixer took nothing (`address`). */
  failed: (address: string) => string
  /** It stopped answering midway (`address`): what was written can be undone. */
  partly: (address: string) => string
  /** Done: `count` changes. */
  done: (count: number) => string
  /** Nothing differs. */
  nothing: () => string
  /** Only setup differs (`kinds`), which was held. */
  onlySetup: (kinds: string) => string
}

export interface RestoreToast {
  message: string
  kind: 'success' | 'info' | 'error'
  /** The group to undo; null when nothing was written. */
  groupId: string | null
  /** How long it shows: a warning longer, to read it and still reach Undo. */
  duration: number
}

/** How long a restore's toast shows, ms: the app's usual, and a warning's. */
const SHOWN_MS = 3000
const WARNING_SHOWN_MS = 8000

/**
 * What a restore or a Back to says it did: done, done in part (the mixer
 * stopped answering, or never answered for some settings, which stay as
 * they are), nothing to do, or only setup differing, which it held.
 */
export function restoreToast(
  result: RestoreResult,
  texts: RestoreTexts,
  t: TFunction<'mixing'>,
  language: string,
): RestoreToast {
  const toast = toastOf(result, texts, t, language)
  return {
    ...toast,
    duration: toast.kind === 'error' ? WARNING_SHOWN_MS : SHOWN_MS,
  }
}

function toastOf(
  result: RestoreResult,
  texts: RestoreTexts,
  t: TFunction<'mixing'>,
  language: string,
): Omit<RestoreToast, 'duration'> {
  const kept = setupKinds(
    result.held.map((held) => held.setup),
    t,
    language,
  )
  const unread =
    result.unread.length > 0
      ? t('scenes.unreadKept', { count: result.unread.length })
      : ''
  const join = (...parts: string[]) => parts.filter(Boolean).join(' ')
  const address = result.failed?.address ?? ''
  if (!result.groupId) {
    if (result.failed) {
      return { message: texts.failed(address), kind: 'error', groupId: null }
    }
    return {
      message: join(kept ? texts.onlySetup(kept) : texts.nothing(), unread),
      kind: unread ? 'error' : 'info',
      groupId: null,
    }
  }
  if (result.failed) {
    return {
      message: texts.partly(address),
      kind: 'error',
      groupId: result.groupId,
    }
  }
  return {
    message: join(
      texts.done(result.applied),
      kept && t('scenes.setupKept', { kinds: kept }),
      unread,
    ),
    kind: unread ? 'error' : 'success',
    groupId: result.groupId,
  }
}
