import { useTranslation } from 'react-i18next'

import { useScreens } from '~/features/presentation/hooks/useScreens'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { ScreenLinkForm, type ScreenLinkSettings } from './ScreenLinkForm'
import { ScreenQrSwitch } from './ScreenQrSwitch'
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
  const { links, share } = useSharedScreens()
  const { data: screens = [] } = useScreens()
  const picked = screens.find((screen) => screen.id === screenId)
  // Its QR code can be on the screen from before: here it can come off.
  const hasLink = links.data?.some((link) => link.screenId === screenId)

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
    >
      {picked && hasLink && (
        <ScreenQrSwitch screenId={picked.id} screenName={picked.name} />
      )}
    </ScreenLinkForm>
  )
}
