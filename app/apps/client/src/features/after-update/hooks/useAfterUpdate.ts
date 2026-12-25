import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import { isLocalhost } from '~/config'
import { usePresentationState } from '~/features/presentation/hooks'
import { useIsStandalone } from '~/hooks/useIsStandalone'
import { usePermissions } from '~/provider/permissions-provider'
import { createLogger } from '~/utils/logger'
import {
  type AfterUpdateNotice,
  type AfterUpdateState,
  closeAfterUpdateNotice,
  getAfterUpdate,
} from '../service/afterUpdateApi'

const logger = createLogger('after-update')

const AFTER_UPDATE_KEY = ['after-update']

/** How often a notice still to show asks whether something went on air. */
const ON_AIR_POLL_MS = 3000

/**
 * The one place that says whether something may show itself after an update:
 * the update, until `notice` is closed for it, while no presentation, live
 * stream or recording runs; null otherwise. Only for an administrator on
 * the church computer, in the app's own window (not one of its pages popped
 * out).
 */
export function useAfterUpdate(notice: AfterUpdateNotice) {
  const queryClient = useQueryClient()
  const { isApp } = usePermissions()
  const isStandalone = useIsStandalone()
  const isWaiting = (state?: AfterUpdateState) =>
    Boolean(state?.update && !state.update.closed.includes(notice))
  const { data } = useQuery({
    queryKey: AFTER_UPDATE_KEY,
    queryFn: getAfterUpdate,
    enabled: isApp && isLocalhost() && !isStandalone,
    refetchInterval: ({ state }) =>
      isWaiting(state.data) ? ON_AIR_POLL_MS : false,
  })
  // Pushed by the socket: gone the moment something is presented.
  const { data: presentation } = usePresentationState()
  const isPresenting =
    !presentation ||
    (!presentation.isHidden &&
      (presentation.temporaryContent !== null ||
        presentation.currentSongSlideId !== null))

  const { mutate } = useMutation({
    mutationFn: () => closeAfterUpdateNotice(notice),
    onMutate: async () => {
      // A read under way would bring the notice back for a moment.
      await queryClient.cancelQueries({ queryKey: AFTER_UPDATE_KEY })
      queryClient.setQueryData<AfterUpdateState>(AFTER_UPDATE_KEY, (state) =>
        state?.update
          ? {
              ...state,
              update: {
                ...state.update,
                closed: [...state.update.closed, notice],
              },
            }
          : state,
      )
    },
    onError: (error) => logger.error('Notice not closed', error),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: AFTER_UPDATE_KEY }),
  })
  const close = useCallback(() => mutate(), [mutate])

  return {
    update:
      isWaiting(data) && !data?.onAir && !isPresenting
        ? (data?.update ?? null)
        : null,
    close,
  }
}
