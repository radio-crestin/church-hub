import { KeyRound, Monitor, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AccessLinkList } from '~/features/access-links'
import { NewCodeNote } from '~/features/direct-link'
import { SettingsSection } from '~/features/settings'
import { ScreenLinkList } from '~/features/shared-screens'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button/Button'
import { ShareDialog } from './ShareDialog'
import { useShareKinds } from '../hooks/useShareKinds'
import type { ShareKind } from '../types'

/**
 * Settings › Shared links: every link shared, to copy again or delete,
 * screens' live links apart from access links; each list makes a new one.
 */
export function SharedLinksPage() {
  const { t } = useTranslation('settings')
  const kinds = useShareKinds()
  const { needsNewCode } = usePermissions()
  const [sharing, setSharing] = useState<ShareKind | null>(null)

  const newLink = (kind: ShareKind) => (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => setSharing(kind)}
      data-testid={`shared-links-new-${kind}`}
    >
      <Plus size={16} strokeWidth={1.5} />
      {t('sections.sharing.page.newLink')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-3">
      {kinds.includes('screen') && (
        <SettingsSection
          title={t('sections.sharing.page.screens')}
          description={t('sections.sharing.page.screensDescription')}
          icon={Monitor}
          actions={newLink('screen')}
          testId="shared-links-screens"
        >
          <ScreenLinkList />
        </SettingsSection>
      )}
      {kinds.includes('access') && (
        <SettingsSection
          title={t('sections.sharing.page.access')}
          description={t('sections.sharing.page.accessDescription')}
          icon={KeyRound}
          actions={!needsNewCode && newLink('access')}
          testId="shared-links-access"
        >
          {needsNewCode ? <NewCodeNote /> : <AccessLinkList />}
        </SettingsSection>
      )}
      {sharing && (
        <ShareDialog
          start={{ kind: sharing }}
          onClose={() => setSharing(null)}
        />
      )}
    </div>
  )
}
