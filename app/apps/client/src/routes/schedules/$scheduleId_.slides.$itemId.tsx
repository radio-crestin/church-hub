import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { LinkedItemGate, useLocalId } from '~/features/shared-links'
import { DeckEditorPage } from '~/features/slides-deck/editor/components/DeckEditorPage'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'

interface DeckEditorSearch {
  /** The slide open first (0-based). */
  slide?: number
}

export const Route = createFileRoute('/schedules/$scheduleId_/slides/$itemId')({
  component: DeckEditorRoute,
  validateSearch: (search: Record<string, unknown>): DeckEditorSearch => ({
    slide: Number.isInteger(Number(search.slide))
      ? Number(search.slide)
      : undefined,
  }),
})

/** A program item's slides in the editor; the program by its id or the church's uuid, the item as useDeckAddress names it. */
function DeckEditorRoute() {
  const navigate = useNavigate()
  const { scheduleId, itemId } = Route.useParams()
  const { slide } = Route.useSearch()
  const local = useLocalId('schedules', scheduleId)
  const back = () =>
    navigate({ to: '/schedules/$scheduleId', params: { scheduleId } })
  return (
    <PagePermissionGuard permission="programs.edit">
      <LinkedItemGate kind="schedules" local={local} onBack={back}>
        {(id) => (
          <DeckEditorPage
            scheduleId={id}
            itemName={itemId}
            slideIndex={slide ?? 0}
            onBack={back}
          />
        )}
      </LinkedItemGate>
    </PagePermissionGuard>
  )
}
