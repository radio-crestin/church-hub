import { createFileRoute, useNavigate, useSearch } from '@tanstack/react-router'
import { useCallback, useEffect } from 'react'

import { setSchedulesLastVisited } from '~/features/navigation'
import {
  ScheduleEditor,
  SchedulePresenter,
} from '~/features/schedules/components'
import { useSchedule } from '~/features/schedules/hooks/useSchedule'
import { warmProgramPage } from '~/features/schedules/loaders/warmProgramPage'
import {
  LinkedItemGate,
  useAddressByUuid,
  useLocalId,
} from '~/features/shared-links'
import { useMarkEntitySeen } from '~/features/sync'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'

/**
 * Search params for deep-linking to specific schedule items
 */
interface ScheduleSearchParams {
  /** Flat item index to navigate to (0-based) */
  itemIndex?: number
}

export const Route = createFileRoute('/schedules/$scheduleId')({
  component: ScheduleEditorPage,
  // A new program has nothing to load; a link (uuid) is looked up by the page.
  loader: ({ params }) => {
    const scheduleId = Number(params.scheduleId)
    if (scheduleId > 0) return warmProgramPage(scheduleId)
  },
  validateSearch: (search: Record<string, unknown>): ScheduleSearchParams => ({
    itemIndex:
      typeof search.itemIndex === 'number'
        ? search.itemIndex
        : typeof search.itemIndex === 'string'
          ? parseInt(search.itemIndex, 10) || undefined
          : undefined,
  }),
})

/**
 * A program: its editor when new, else its presenter. The address names it
 * by this database's id or by the church's uuid (a link from another
 * device): the uuid is looked up first.
 */
function ScheduleEditorPage() {
  const navigate = useNavigate()
  const { scheduleId } = Route.useParams()
  const local = useLocalId('schedules', scheduleId)
  if (scheduleId === 'new') {
    return (
      <PagePermissionGuard permission="programs.create">
        <ScheduleRoutePage numericId={null} />
      </PagePermissionGuard>
    )
  }
  return (
    <LinkedItemGate
      kind="schedules"
      local={local}
      onBack={() => navigate({ to: '/schedules' })}
    >
      {(id) => <ScheduleRoutePage numericId={id} />}
    </LinkedItemGate>
  )
}

function ScheduleRoutePage({ numericId }: { numericId: number | null }) {
  const navigate = useNavigate()
  const { scheduleId } = Route.useParams()
  const { itemIndex: urlItemIndex } = useSearch({
    from: '/schedules/$scheduleId',
  })
  const isNew = numericId === null
  const { data: schedule } = useSchedule(numericId ?? undefined)
  useAddressByUuid(
    'schedules',
    scheduleId,
    schedule,
    useCallback(
      (uuid: string) =>
        navigate({
          to: '/schedules/$scheduleId',
          params: { scheduleId: uuid },
          search: true,
          replace: true,
        }),
      [navigate],
    ),
  )

  // Opening a schedule reviews its "updated elsewhere" sync badge.
  useMarkEntitySeen('schedule', numericId)

  // Save last visited schedule to localStorage
  useEffect(() => {
    if (!isNew && numericId) {
      setSchedulesLastVisited({ scheduleId: numericId })
    }
  }, [isNew, numericId])

  const handleBack = () => {
    navigate({ to: '/schedules' })
  }

  const handleScheduleCreated = (newId: number) => {
    // Navigate to the newly created schedule
    navigate({
      to: '/schedules/$scheduleId',
      params: { scheduleId: String(newId) },
      replace: true,
    })
  }

  // For new schedules, show the editor
  if (isNew) {
    return (
      <ScheduleEditor
        scheduleId={null}
        onBack={handleBack}
        onScheduleCreated={handleScheduleCreated}
      />
    )
  }

  // For existing schedules, show the presenter (which now has all editing capabilities)
  return (
    <SchedulePresenter
      scheduleId={numericId}
      onBack={handleBack}
      onDeleted={handleBack}
      urlItemIndex={urlItemIndex}
    />
  )
}
