import { CalendarDays } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyLibraryPage } from '~/features/sync'
import { EmptyState } from '~/ui/page'

interface SchedulePanelNoProgramsProps {
  /** Whether this user may make programs (the header's green +). */
  canCreate: boolean
}

/** No program yet: points to the header's green + instead of another page. */
export function SchedulePanelNoPrograms({
  canCreate,
}: SchedulePanelNoProgramsProps) {
  const { t } = useTranslation('schedules')

  return (
    <EmptyLibraryPage>
      <EmptyState
        icon={CalendarDays}
        title={t('panel.noSchedules')}
        hint={canCreate ? t('panel.noSchedulesDescription') : undefined}
        testId="schedule-panel-no-programs"
      />
    </EmptyLibraryPage>
  )
}
