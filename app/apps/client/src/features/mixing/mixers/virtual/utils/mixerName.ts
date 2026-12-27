import type { TFunction } from 'i18next'

import type { MixerTag } from '../../../types'

/** What the server calls the ready-made virtual mixer until someone renames it. */
const UNNAMED = 'Virtual mixer'

/** A virtual mixer nobody named: the ready-made one, until it is renamed. */
export const isUnnamed = ({ kind, id, name }: MixerTag): boolean =>
  kind === 'virtual' &&
  (name === null || (id === 'virtual' && name === UNNAMED))

/** A mixer's name as people read it: the ready-made virtual mixer's in their language, until it is renamed. */
export const mixerName = (mixer: MixerTag, t: TFunction): string =>
  isUnnamed(mixer) ? t('mixing:mixers.virtual') : (mixer.name ?? mixer.id)
