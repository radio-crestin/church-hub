import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { useAddItemToSchedule } from '../../hooks'
import type { AddToScheduleInput } from '../../types'

const logger = createLogger('schedules:add-item')

/** Adds an item to a presentation and says how it went. */
export function useAddFoundItem(scheduleId: number, onAdded?: () => void) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const { mutateAsync } = useAddItemToSchedule()

  return useCallback(
    async (input: AddToScheduleInput, name: string): Promise<void> => {
      const result = await mutateAsync({ scheduleId, input }).catch((error) => {
        logger.error(`Adding to presentation ${scheduleId} failed`, error)
        return { success: false, error: undefined }
      })
      if (!result.success) {
        showToast(t('messages.notAdded', { name }), 'error')
        return
      }
      showToast(t('messages.nameAdded', { name }), 'success')
      onAdded?.()
    },
    [mutateAsync, onAdded, scheduleId, showToast, t],
  )
}
