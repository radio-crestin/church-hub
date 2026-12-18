import type { TFunction } from 'i18next'

import type { Recording } from '../types'

/** A recording's name as the app shows it: a listen's take keeps Church Hub's own name in the person's language. */
export function recordingName(
  recording: Pick<Recording, 'name' | 'listen'>,
  t: TFunction<'mixing'>,
): string {
  return recording.listen && !recording.listen.named
    ? t('recordings.listenName', { label: recording.listen.target.label })
    : recording.name
}
