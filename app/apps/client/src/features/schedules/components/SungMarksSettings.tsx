import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useShowSungMarks } from '../hooks/useShowSungMarks'

/** Settings › Presentations: show the "sung / read" circle beside each item. */
export function SungMarksSettings() {
  const { t } = useTranslation('schedules')
  const { enabled, setEnabled } = useShowSungMarks()

  return (
    <SwitchRow
      label={t('settings.sungMarks.label')}
      description={t('settings.sungMarks.description')}
      checked={enabled}
      onCheckedChange={setEnabled}
      testId="presentations-show-sung-marks"
    />
  )
}
