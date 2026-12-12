import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { ScreenLinkForm, type ScreenLinkSettings } from './ScreenLinkForm'
import { useSharedScreens } from '../hooks/useSharedScreens'
import type { SharedScreenInfo } from '../types'

const logger = createLogger('shared-screens')

interface ScreenLinkStepProps {
  screenId: number | null
  onScreenChange: (screenId: number) => void
  onCreated: (link: SharedScreenInfo) => void
}

/** The share dialog's screen step: pick the screen, make its link. */
export function ScreenLinkStep({
  screenId,
  onScreenChange,
  onCreated,
}: ScreenLinkStepProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { share } = useSharedScreens({ enabled: false })

  const create = async (settings: ScreenLinkSettings) => {
    if (screenId === null) return
    try {
      onCreated(await share.mutateAsync({ ...settings, screenId }))
    } catch (error) {
      logger.error('Shared screen link not made', error)
      showToast(t('sections.screens.share.createError'), 'error')
    }
  }

  return (
    <ScreenLinkForm
      screenId={screenId}
      onScreenChange={onScreenChange}
      creating={share.isPending}
      onCreate={(settings) => void create(settings)}
    />
  )
}
