import { Link } from '@tanstack/react-router'
import { ChevronRight, Video } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SoundSyncLine } from '~/features/mixing/obs/components/SoundSyncLine'
import { useObsStatus } from '~/features/mixing/obs/hooks/useObsStatus'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { usePermissions } from '~/provider/permissions-provider'

/** Where the cameras are lined up with the sound: Mixing › Stream › Cameras, on this same OBS connection. */
export function OBSCameraSyncSection() {
  const { t } = useTranslation('livestream')
  const { hasPermission } = usePermissions()
  const canView = hasPermission('mixing.view')
  const { data } = useObsStatus(canView)
  if (!canView) return null
  return (
    <SettingsSection
      title={t('obsSettings.cameraSync.title')}
      description={t('obsSettings.cameraSync.description')}
      icon={Video}
      testId="obs-settings-camera-sync"
    >
      {data?.soundSync && <SoundSyncLine sync={data.soundSync} />}
      <Link
        to="/mixing"
        search={{ view: 'stream' }}
        className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-lg bg-field px-3 py-2 text-sm font-medium text-fg hover:bg-hover"
        data-testid="obs-settings-open-camera-sync"
      >
        {t('obsSettings.cameraSync.open')}
        <ChevronRight className="h-4 w-4 text-fg-label" strokeWidth={1.5} />
      </Link>
    </SettingsSection>
  )
}
