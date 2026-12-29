import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { EngineBar } from './EngineBar'
import { HostFxSlots } from './HostFxSlots'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useHostFxLive } from '../hooks/useHostFxLive'
import { useHostFxRouting } from '../hooks/useHostFxRouting'

/** Settings › Mixing › Effects on this computer: whether they run, and every one there is; each is also in the panel of the channel it changes. */
export function HostFxOverview() {
  const { t } = useTranslation('mixing')
  const { isConnected, canSetup } = useMixingConsole()
  const routing = useHostFxRouting(true)
  const live = useHostFxLive(true)
  const [isAdding, setIsAdding] = useState(false)
  const isEmpty = routing.data?.slots.length === 0
  return (
    <SettingsSection title={t('hostFx.running')} testId="mixing-hostfx">
      <div className="mt-3 flex flex-col gap-3">
        <EngineBar
          engine={live.data?.engine}
          canSetup={canSetup}
          addBlocked={isConnected ? null : t('hostFx.connectFirst')}
          onAdd={() => setIsAdding(true)}
        />
        {!isConnected && (
          <p className="text-sm text-fg-hint">{t('hostFx.connectFirst')}</p>
        )}
        {isEmpty && (
          <p className="text-sm text-fg-hint" data-testid="hostfx-empty">
            {t('hostFx.empty.text')}
          </p>
        )}
        <HostFxSlots
          isAdding={isAdding}
          onAddingDone={() => setIsAdding(false)}
        />
      </div>
    </SettingsSection>
  )
}
