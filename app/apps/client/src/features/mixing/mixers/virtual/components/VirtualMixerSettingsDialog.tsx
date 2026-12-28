import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { VirtualMixerSettings } from './VirtualMixerSettings'
import { HostFxDialog } from '../../../hostfx/components/HostFxDialog'
import type { Mixer } from '../../types'

interface VirtualMixerSettingsDialogProps {
  mixer: Mixer
  onClose: () => void
  onRemoved: () => void
}

/** The desk's virtual mixer: its settings in a window over it. */
export function VirtualMixerSettingsDialog({
  mixer,
  onClose,
  onRemoved,
}: VirtualMixerSettingsDialogProps) {
  const { t } = useTranslation('mixing')
  return (
    <HostFxDialog
      title={t('virtual.settings.title')}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('hostFx.close')}</Button>}
      testId="virtual-mixer-settings"
    >
      <VirtualMixerSettings mixer={mixer} onRemoved={onRemoved} />
    </HostFxDialog>
  )
}
