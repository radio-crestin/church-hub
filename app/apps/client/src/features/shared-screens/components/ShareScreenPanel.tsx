import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useScreens } from '~/features/presentation/hooks/useScreens'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { ActiveLinks } from './ActiveLinks'
import { NewestLink } from './NewestLink'
import { NewLinkForm, type NewLinkSettings } from './NewLinkForm'
import { useSharedScreens } from '../hooks/useSharedScreens'

const logger = createLogger('shared-screens')

interface ShareScreenPanelProps {
  screenId: number
  onScreenChange: (screenId: number) => void
  /** Names the panel for the dialog or window holding it. */
  titleId: string
  /** Buttons beside the title: pop out, close. */
  actions?: ReactNode
}

/**
 * "Share live" (T-3028): links anyone watches a screen live with, on a
 * phone or laptop, in step with the projector: a new one for the screen
 * picked, the newest as a QR code (here, and on the screen itself when
 * asked), and every link that stands with how many watch it. Drawn in the
 * share dialog and in its own window alike.
 */
export function ShareScreenPanel({
  screenId,
  onScreenChange,
  titleId,
  actions,
}: ShareScreenPanelProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { data: screens = [] } = useScreens()
  const screenName = screens.find((screen) => screen.id === screenId)?.name
  const { links, share, unshare } = useSharedScreens(screenId)
  const standing = links.data ?? []
  const newest = standing[0]

  const create = async (settings: NewLinkSettings) => {
    try {
      await share.mutateAsync(settings)
    } catch (error) {
      logger.error('Shared screen link not made', error)
      showToast(t('sections.screens.share.createError'), 'error')
    }
  }

  return (
    <div className="flex flex-col">
      <header className="flex items-start gap-3 px-5 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-semibold text-fg">
            {t('sections.screens.share.title', { name: screenName ?? '' })}
          </h2>
          <p className="mt-1 text-sm text-fg-hint">
            {t('sections.screens.share.description')}
          </p>
        </div>
        {actions && <div className="-mt-1 -mr-2 flex gap-1">{actions}</div>}
      </header>
      <div className="px-5 pb-5">
        <NewLinkForm
          screenId={screenId}
          onScreenChange={onScreenChange}
          creating={share.isPending}
          onCreate={create}
        />
      </div>
      {newest && (
        <div className="border-t border-line px-5 py-4">
          <NewestLink
            url={newest.url}
            screenId={screenId}
            screenName={screenName ?? ''}
          />
        </div>
      )}
      {standing.length > 0 && (
        <div className="border-t border-line px-5 pt-4 pb-3">
          <ActiveLinks links={standing} unshare={unshare} />
        </div>
      )}
    </div>
  )
}
