import { Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { LineCheckSession } from './LineCheckSession'
import { NewLineCheckForm } from './NewLineCheckForm'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { SignalSessionSummary } from '../types'

/**
 * Rooms › Phone line check: someone walks the stage with a phone that plays a
 * test signal, and Church Hub listens to each mic and tells them on the phone
 * how it sounds. An agent runs the same check (the phone-line-check playbook);
 * both show here.
 */
export function PhoneLineCheckCard() {
  const { t } = useTranslation('mixing')
  const { isConnected, mix, canControl } = useMixingConsole()
  const sessions = useMixingTool<SignalSessionSummary[]>(
    'signal',
    'app_signal_sessions',
  )
  const [starting, setStarting] = useState(false)
  const list = sessions.data ?? []
  const active = list.filter((s) => s.status === 'active')
  const showForm = canControl && (starting || active.length === 0)

  return (
    <SettingsSection
      testId="mixing-line-check"
      icon={Smartphone}
      title={t('lineCheck.title')}
      description={t('lineCheck.description')}
      actions={
        canControl && active.length > 0 && !starting ? (
          <Button
            variant="secondary"
            size="sm"
            className="pointer-coarse:h-11"
            onClick={() => setStarting(true)}
          >
            {t('lineCheck.new')}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {showForm && (
          <NewLineCheckForm
            channels={mix?.channels ?? []}
            isConnected={isConnected}
            onStarted={() => setStarting(false)}
            onCancel={active.length > 0 ? () => setStarting(false) : undefined}
          />
        )}
        {list.map((session) => (
          <LineCheckSession
            key={session.id}
            session={session}
            canControl={canControl}
            isConnected={isConnected}
          />
        ))}
        {!canControl && list.length === 0 && (
          <p className="text-sm text-fg-hint">{t('lineCheck.none')}</p>
        )}
      </div>
    </SettingsSection>
  )
}
