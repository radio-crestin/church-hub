import type { TFunction } from 'i18next'

import type { MixerTag } from '../../../types'

/** What the server calls the ready-made virtual mixer until someone renames it. */
const UNNAMED = 'Virtual mixer'

/** A mixer's name as people read it: the ready-made virtual mixer's in their language, until it is renamed. */
export const mixerName = (
  { kind, id, name }: MixerTag,
  t: TFunction,
): string =>
  kind === 'virtual' &&
  (name === null || (id === 'virtual' && name === UNNAMED))
    ? t('mixing:mixers.virtual')
    : (name ?? id)
