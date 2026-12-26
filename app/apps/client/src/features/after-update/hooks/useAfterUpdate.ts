import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import { createLogger } from '~/utils/logger'
import { AFTER_UPDATE_KEY, useAfterUpdateQuery } from './useAfterUpdateQuery'
import {
  type AfterUpdateNotice,
  type AfterUpdateState,
  closeAfterUpdateNotice,
} from '../service/afterUpdateApi'

const logger = createLogger('after-update')

/**
 * This computer's last update, what may still be said about it and how to
 * close that until the next one. Null everywhere but where it may be said:
 * see useAfterUpdateQuery. Whether it may be said now is useQuietStart's.
 */
export function useAfterUpdate() {
  const queryClient = useQueryClient()
  const { data } = useAfterUpdateQuery()

  const close = useCallback(
    async (...notices: AfterUpdateNotice[]) => {
      // Sent in the press itself, before anything is awaited: the app may go
      // with it.
      const sent = Promise.all(notices.map(closeAfterUpdateNotice)).catch(
        (error) => logger.error('Notice not closed', error),
      )
      // A read under way would bring the notice back for a moment.
      await queryClient.cancelQueries({ queryKey: AFTER_UPDATE_KEY })
      queryClient.setQueryData<AfterUpdateState>(AFTER_UPDATE_KEY, (state) =>
        state?.update
          ? {
              ...state,
              update: {
                ...state.update,
                closed: [...state.update.closed, ...notices],
              },
            }
          : state,
      )
      await sent
      await queryClient.invalidateQueries({ queryKey: AFTER_UPDATE_KEY })
    },
    [queryClient],
  )

  const update = data?.update ?? null
  return {
    update,
    isWaiting: (notice: AfterUpdateNotice) =>
      update !== null && !update.closed.includes(notice),
    close,
  }
}
