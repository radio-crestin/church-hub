import { useTranslation } from 'react-i18next'

import { PrefsGroup } from './PrefsGroup'
import { UsbRecorder } from './UsbRecorder'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { byAddress, useConsoleSection } from '../hooks/useConsoleSection'
import { useConsoleSectionWrite } from '../hooks/useConsoleSectionWrite'

const SECTIONS = ['-stat/tape'] as const

/** The X Airs with a USB stick recorder (the XR18 has none: Church Hub records over USB). */
const HAS_RECORDER = new Set(['XR12', 'XR16'])

/** In Recordings, the connected XR12's or XR16's own USB stick recorder; nothing for another mixer. */
export function ConsoleUsbRecorder() {
  const { isConnected, status } = useMixingConsole()
  const hasRecorder = HAS_RECORDER.has(status?.console?.model ?? '')
  return isConnected && hasRecorder ? <RecorderGroup /> : null
}

function RecorderGroup() {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const recorder = useConsoleSection(SECTIONS)
  const onWrite = useConsoleSectionWrite(SECTIONS)
  const state = byAddress(recorder.data, '/-stat/tape/state')
  if (!state) return null
  return (
    <PrefsGroup
      title={t('routingFx.preferences.recorder.title')}
      description={t('routingFx.preferences.recorder.help')}
      testId="mixing-preferences-recorder"
    >
      <UsbRecorder
        state={state}
        file={byAddress(recorder.data, '/-stat/tape/file')}
        elapsed={byAddress(recorder.data, '/-stat/tape/etime')}
        disabled={!canControl}
        onWrite={onWrite}
      />
    </PrefsGroup>
  )
}
