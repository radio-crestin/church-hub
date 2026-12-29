import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useTerminalActions } from '../hooks/useTerminalActions'

interface OtherDevicesRowProps {
  on: boolean
  /** An administrator at this computer: the only one who may change it. */
  canChange: boolean
}

/** "Terminals from other devices": on over an encrypted connection, until an administrator turns it off at this computer. */
export function OtherDevicesRow({ on, canChange }: OtherDevicesRowProps) {
  const { t } = useTranslation('mixing')
  const { otherDevices } = useTerminalActions()
  return (
    <SwitchRow
      label={t('terminals.otherDevices.label')}
      description={t(
        canChange
          ? 'terminals.otherDevices.hint'
          : 'terminals.otherDevices.adminOnly',
      )}
      checked={on}
      onCheckedChange={(next) => otherDevices.mutate(next)}
      disabled={!canChange || otherDevices.isPending}
      testId="mixing-terminals-other-devices"
    />
  )
}
