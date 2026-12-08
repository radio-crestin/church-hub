import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { SharedScreenLinkRow } from './SharedScreenLinkRow'
import type { useSharedScreens } from '../hooks/useSharedScreens'
import type { SharedScreenInfo } from '../types'

const logger = createLogger('shared-screens')

interface ActiveLinksProps {
  links: SharedScreenInfo[]
  unshare: ReturnType<typeof useSharedScreens>['unshare']
}

/** Every link of the screen that still works, to copy, open or revoke. */
export function ActiveLinks({ links, unshare }: ActiveLinksProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()

  const revoke = async (id: string) => {
    try {
      await unshare.mutateAsync(id)
      showToast(t('sections.screens.share.revoked'), 'success')
    } catch (error) {
      logger.error('Shared screen link not revoked', error)
      showToast(t('sections.screens.share.revokeError'), 'error')
    }
  }

  return (
    <section aria-labelledby="share-screen-links" className="flex flex-col">
      <h3
        id="share-screen-links"
        className="flex items-baseline gap-2 text-sm font-medium text-fg"
      >
        {t('sections.screens.share.active')}
        <span className="text-xs font-normal text-fg-hint tabular-nums">
          {links.length}
        </span>
      </h3>
      <ul
        className="mt-1 flex flex-col divide-y divide-line"
        data-testid="share-screen-links"
      >
        {links.map((link) => (
          <SharedScreenLinkRow
            key={link.id}
            link={link}
            revoking={unshare.isPending && unshare.variables === link.id}
            onRevoke={() => revoke(link.id)}
          />
        ))}
      </ul>
    </section>
  )
}
