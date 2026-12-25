import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useEffect } from 'react'

import type {
  ScheduleItem,
  ScheduleWithItems,
} from '~/features/schedules/types'
import { localIdQueryKey } from '~/features/shared-links/hooks/useLocalId'
import { keepsAddresses } from '~/features/shared-links/utils/keepsAddresses'
import { isItemId, slideIdsOf } from '../utils/findDeckItem'

const ROUTE = '/schedules/$scheduleId_/slides/$itemId'

/**
 * Keeps the editor's address the church's (keepsAddresses): the program by
 * its uuid, the deck by one of its slides, and the slide open now
 * (`slideIndex`), so a phone that moves to another server of the church
 * opens the same slide of the same deck, never another with its number.
 */
export function useDeckAddress(
  schedule: ScheduleWithItems | null | undefined,
  item: ScheduleItem | undefined,
  slideIndex: number,
): void {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const params = useParams({ from: ROUTE })
  const { slide = 0 } = useSearch({ from: ROUTE })

  useEffect(() => {
    if (!keepsAddresses() || !schedule || !item) return
    const slideIds = slideIdsOf(item)
    const deckName = slideIds.includes(params.itemId)
      ? params.itemId
      : (slideIds.find((id) => !isItemId(id)) ?? params.itemId)
    const { id, uuid } = schedule
    if (
      params.scheduleId === uuid &&
      params.itemId === deckName &&
      slide === slideIndex
    ) {
      return
    }
    // Known already, so the page stays as it is.
    queryClient.setQueryData(localIdQueryKey('schedules', uuid), id)
    void navigate({
      to: '/schedules/$scheduleId/slides/$itemId',
      params: { scheduleId: uuid, itemId: deckName },
      search: { slide: slideIndex || undefined },
      replace: true,
    })
  }, [schedule, item, params, slide, slideIndex, navigate, queryClient])
}
