import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { DetectRoles } from './DetectRoles'
import { ModeRules } from './ModeRules'
import { ProfilesList } from './ProfilesList'
import { SceneRules } from './SceneRules'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import type { BroadcastConfig, BroadcastStatus } from '../types'

interface ProfilesDialogProps {
  config: BroadcastConfig
  status: BroadcastStatus | undefined
  onClose: () => void
}

/**
 * Profiles: which channels a part of the service has on air, saved by name; the rules that pick one (an OBS scene,
 * or what the mix hears: speech, song, prayer); and what it listens to for that: whose channels are the preacher's,
 * the team's and the room's.
 */
export function ProfilesDialog({
  config,
  status,
  onClose,
}: ProfilesDialogProps) {
  const { t } = useTranslation('mixing')
  return (
    <HostFxDialog
      title={t('broadcast.profiles.title')}
      description={t('broadcast.profiles.description')}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('hostFx.close')}</Button>}
      testId="broadcast-profiles"
    >
      <div className="flex flex-col gap-6">
        <ProfilesList config={config} status={status} />
        <ModeRules config={config} />
        <SceneRules config={config} />
        <DetectRoles config={config} />
      </div>
    </HostFxDialog>
  )
}
