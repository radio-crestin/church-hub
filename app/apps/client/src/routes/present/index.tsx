import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ControlRoom, usePresentationState } from '~/features/presentation'
import {
  ControlRoomQueue,
  QueueAdding,
  useLiveProgramNavigation,
  useQueueSchedule,
  useScheduleFlatNavigation,
} from '~/features/schedules'
import { warmControlRoomPage } from '~/features/schedules/loaders/warmControlRoomPage'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'

export const Route = createFileRoute('/present/')({
  component: PresentPage,
  loader: () => warmControlRoomPage(),
})

function PresentPage() {
  const { t } = useTranslation('schedules')
  const liveProgram = useLiveProgramNavigation()
  // With nothing on the screens, Next starts the queue; a song or verse put
  // up on its own keeps moving through itself.
  const { data: state } = usePresentationState()
  const { data: queue } = useQueueSchedule()
  const queueNav = useScheduleFlatNavigation({ scheduleId: queue?.id })
  const isScreenFree = !state?.temporaryContent || state.isHidden
  // A program hidden off the screens still holds the column, not the queue.
  const queueWaits =
    isScreenFree &&
    queueNav.flatItems.length > 0 &&
    (!liveProgram || queueNav.isScheduleLive)
  const steps = liveProgram ?? (queueWaits ? queueNav : null)
  return (
    <PagePermissionGuard permission="control_room.view">
      <div className="h-full">
        <QueueAdding>
          <ControlRoom
            liveProgram={steps}
            queueWaits={queueWaits}
            playlist={<ControlRoomQueue />}
            playlistTitle={t('queue.title')}
          />
        </QueueAdding>
      </div>
    </PagePermissionGuard>
  )
}
