import { Link } from '@tanstack/react-router'
import { ChevronRight, Radio } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePlayingMixerId } from '~/features/mixing/mixers/virtual/hooks/usePlayingMixerId'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { usePermissions } from '~/provider/permissions-provider'

/** Where the stream's own sound is mixed: Mixing › Stream › Broadcast mix, sent into OBS or this stream. */
export function BroadcastMixSection() {
  const { t } = useTranslation('livestream')
  const playing = usePlayingMixerId()
  const { hasPermission } = usePermissions()
  if (!hasPermission('mixing.view')) return null
  return (
    <SettingsSection
      title={t('sourceSettings.broadcastMix.title')}
      description={t('sourceSettings.broadcastMix.description')}
      icon={Radio}
      testId="livestream-broadcast-mix"
    >
      <Link
        to="/mixing"
        search={{ mixer: playing }}
        className="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-field px-3 py-2 text-sm font-medium text-fg hover:bg-hover"
        data-testid="livestream-broadcast-mix-link"
      >
        {t('sourceSettings.broadcastMix.open')}
        <ChevronRight className="h-4 w-4 text-fg-label" strokeWidth={1.5} />
      </Link>
    </SettingsSection>
  )
}
