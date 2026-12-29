import { Lock, MonitorSmartphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { EmptyState } from '~/ui/page'
import { TerminalsWorkspace } from './TerminalsWorkspace'
import { MixingRequestError } from '../../service/MixingRequestError'
import { TERMINAL_VIEW_PERMISSIONS } from '../constants'
import { useTerminals } from '../hooks/useTerminals'

/** The agents' conversations, on Agents or beside the faders, for who may see the terminals from here; else why they can't. */
export function TerminalsView({
  isInPane = false,
  onOpenChanges,
}: {
  /** Beside the faders, in a pane that frames it already. */
  isInPane?: boolean
  /** Opens what the agent changed on the mixer (the Changes pane). */
  onOpenChanges: () => void
}) {
  const { t } = useTranslation('mixing')
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)
  const { error } = useTerminals(canWatch)

  if (!canWatch) {
    return (
      <EmptyState
        icon={Lock}
        title={t('terminals.locked')}
        panel
        testId="mixing-terminals-locked"
      />
    )
  }
  // Another device: "Terminals from other devices" is off, or it signed in
  // with a code others may have copied.
  if (error instanceof MixingRequestError && error.status === 403) {
    const needsCode = error.code === 'new_code_needed'
    return (
      <EmptyState
        icon={MonitorSmartphone}
        title={t(
          `terminals.otherDevices.${needsCode ? 'needsNewCode' : 'off'}`,
        )}
        panel
        testId={
          needsCode
            ? 'mixing-terminals-new-code'
            : 'mixing-terminals-other-devices-off'
        }
      />
    )
  }

  return (
    <TerminalsWorkspace isInPane={isInPane} onOpenChanges={onOpenChanges} />
  )
}
