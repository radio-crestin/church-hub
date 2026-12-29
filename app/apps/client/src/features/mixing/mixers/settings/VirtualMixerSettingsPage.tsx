import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { useMixers } from '../hooks/useMixers'
import type { Mixer } from '../types'
import { VirtualMixerSettings } from '../virtual/components/VirtualMixerSettings'
import { useOpenVirtualMixer } from '../virtual/hooks/useOpenVirtualMixer'
import { mixerName } from '../virtual/utils/mixerName'
import { virtualMixerPlace } from '../virtual/utils/virtualMixerPlace'

/** Settings › Mixing › Devices › a virtual mixer: what it mixes, the way to its desk, its name, and removing it. */
export function VirtualMixerSettingsPage({ mixer }: { mixer: Mixer }) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { data: mixers } = useMixers()
  const openDesk = useOpenVirtualMixer()
  const { virtual } = mixer

  return (
    <SettingsSubpage
      title={mixerName(mixer, t)}
      testId="mixing-settings-virtual-mixer"
    >
      <SettingsSection
        title={t('mixers.virtual')}
        testId="virtual-mixer-state"
        description={
          virtual &&
          `${virtualMixerPlace(virtual, mixers, t)} · ${t(virtual.enabled ? 'mixers.on' : 'mixersPage.notInUse')}`
        }
        actions={
          <Button
            size="sm"
            onClick={() => openDesk(mixer.id)}
            data-testid="virtual-mixer-open"
          >
            {t('mixersPage.openInMixer')}
          </Button>
        }
      />
      <SettingsSection title={t('virtual.settings.title')}>
        <VirtualMixerSettings
          mixer={mixer}
          onRemoved={() => navigate({ to: '/settings/mixing/devices' })}
        />
      </SettingsSection>
    </SettingsSubpage>
  )
}
