import { useTranslation } from 'react-i18next'

import { ScheduleItemTypeIcon } from '../../components/ScheduleItemTypeIcon'
import { useSchedule } from '../../hooks'
import { scheduleItemShortTitle } from '../../utils/scheduleItemShortTitle'

/** What a presentation holds, before it goes in this one. */
export function ProgramPreview({ scheduleId }: { scheduleId: number }) {
  const { t } = useTranslation(['schedules', 'common'])
  const { data: program } = useSchedule(scheduleId)
  if (!program) return null
  if (program.items.length === 0) {
    return (
      <p className="text-sm text-fg-hint">
        {t('common:addMenu.emptyPresentation')}
      </p>
    )
  }
  return (
    <ol className="space-y-1.5">
      {program.items.map((item) => (
        <li
          key={item.id}
          className="flex items-center gap-2.5 text-sm text-fg-body"
        >
          <ScheduleItemTypeIcon item={item} size="sm" />
          <span className="min-w-0 truncate">
            {scheduleItemShortTitle(item) || t('common:addMenu.video')}
          </span>
        </li>
      ))}
    </ol>
  )
}
