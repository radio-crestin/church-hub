import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useMixingMutation } from './useMixingMutation'
import { useUndoMixChange } from './useUndoMixChange'
import {
  deleteMixLocator,
  saveMixLocator,
  undeleteMixLocator,
} from '../service/mixLocators'
import { restoreMoment } from '../service/restoreMoment'
import type { MixLocator } from '../types'
import { formatClock } from '../utils/formatClock'
import { restoreToast } from '../utils/restoreToast'

/** Going back to a marker, renaming and removing one. Nothing asks to confirm: going back and removing each offer Undo. */
export function useMarkerActions() {
  const { t, i18n } = useTranslation('mixing')
  const { showToast } = useToast()
  const undo = useUndoMixChange()

  const goBack = useMixingMutation(async ({ at }: MixLocator) => {
    const result = await restoreMoment(at)
    if (!result) {
      showToast(t('timeline.nothingSince'), 'info')
      return
    }
    const time = formatClock(at, i18n.language)
    const toast = restoreToast(
      result,
      {
        failed: () => t('timeline.backFailed'),
        partly: () => t('timeline.backPartly', { time }),
        done: () => t('timeline.backDone', { time }),
        nothing: () => t('timeline.nothingSince'),
        onlySetup: (kinds) => t('timeline.onlySetupSince', { kinds }),
      },
      t,
      i18n.language,
    )
    const { groupId } = toast
    showToast(toast.message, toast.kind, {
      duration: toast.duration,
      action: groupId
        ? {
            label: t('changes.undo'),
            onClick: () => undo.mutate({ target: { groupId } }),
          }
        : undefined,
    })
  }, 'mixing-write')

  const rename = useMixingMutation(
    ({ id, name }: Pick<MixLocator, 'id' | 'name'>) =>
      saveMixLocator({ id, name }),
  )

  const bringBack = useMixingMutation(undeleteMixLocator)
  const remove = useMixingMutation(async ({ id, name }: MixLocator) => {
    await deleteMixLocator(id)
    showToast(
      t('timeline.locatorRemoved', { name: name || t('changes.marker') }),
      'info',
      {
        action: {
          label: t('changes.undo'),
          onClick: () => bringBack.mutate(id),
        },
      },
    )
  })

  return { goBack, rename, remove }
}
