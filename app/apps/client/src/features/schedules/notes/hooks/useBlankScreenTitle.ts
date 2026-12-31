import { useTranslation } from 'react-i18next'

import type { ScheduleItem } from '../../types'
import { blankScreenText } from '../utils/blankScreenText'

/** What names a blank screen in the lists: its text, else "Blank screen". */
export function useBlankScreenTitle(): (item: ScheduleItem) => string {
  const { t } = useTranslation('schedules')
  return (item) => blankScreenText(item.note).title || t('slideTemplates.blank')
}
