import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'

interface BackupAudioToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

/** Whether local backups also copy the recordings' audio (notes and analyses are always backed up). */
export function BackupAudioToggle({
  checked,
  onChange,
  disabled,
}: BackupAudioToggleProps) {
  const { t } = useTranslation('mixing')
  return (
    <SwitchRow
      label={t('recordings.settings.backups')}
      description={t('recordings.settings.backupsHint')}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
      testId="mixing-recordings-backups"
    />
  )
}
