import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast/useToast'
import { movingBackgroundsQuery } from './useMovingBackground'
import { downloadMovingBackground } from '../service/movingBackgrounds'

/** Long enough to read and to press Try again. */
const FAILED_MS = 10_000

/**
 * Brings a chosen theme's moving background to the church PC, unless it is
 * there; one that couldn't come says so, with a way to try again.
 */
export function useDownloadMovingBackground() {
  const { t } = useTranslation('presentation')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const { mutate } = useMutation({
    mutationFn: async (name: string) => {
      const all = await queryClient.ensureQueryData(movingBackgroundsQuery)
      const status = all.find((one) => one.name === name)?.status
      if (status && status !== 'ready') await downloadMovingBackground(name)
    },
    onError: (_error, name) =>
      showToast(t('templates.moving.failedToast'), 'error', {
        duration: FAILED_MS,
        action: {
          label: t('templates.moving.tryAgain'),
          onClick: () => mutate(name),
        },
      }),
  })
  return mutate
}
