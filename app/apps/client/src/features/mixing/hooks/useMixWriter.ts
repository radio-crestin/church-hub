import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { MIX_PARAMS_QUERY_KEY, MIX_STATE_QUERY_KEY } from '../constants'
import { applyMixValues } from '../service/applyMixValues'
import type { MixParamInfo, MixState, MixValue } from '../types'
import { applyToMixState } from '../utils/applyToMixState'
import { createMixWriter } from '../utils/createMixWriter'
import { mixingErrorKey } from '../utils/mixingErrorKey'
import { mixTargetKey, mixValueKey } from '../utils/mixValueKey'
import {
  holdPendingMixValue,
  releasePendingMixValue,
} from '../utils/pendingMixValues'

const logger = createLogger('app:mixing')

/**
 * Writes one console value: shown at once (strips and the block's
 * parameters), sent to the console as fast as it answers (latest wins while a
 * control is dragged). `end` marks a drag: its moves (`false`) and last value
 * (`true`) are logged as one change; without it the write is a change of its
 * own. A refused write is said in a toast and the values are read again.
 */
export function useMixWriter() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  const drags = useRef(new Map<string, string>())

  const send = useMemo(
    () =>
      createMixWriter(
        (value, gesture) => applyMixValues([value], gesture),
        (error) => {
          logger.warn('Mix write refused', { error: String(error) })
          showToast(t(mixingErrorKey(error)), 'error')
          void queryClient.invalidateQueries({ queryKey: MIX_STATE_QUERY_KEY })
          void queryClient.invalidateQueries({ queryKey: MIX_PARAMS_QUERY_KEY })
        },
        releasePendingMixValue,
      ),
    [queryClient, showToast, t],
  )

  return useCallback(
    (value: MixValue, end?: boolean) => {
      holdPendingMixValue(value)
      queryClient.setQueryData<MixState>(MIX_STATE_QUERY_KEY, (state) =>
        state ? applyToMixState(state, value) : state,
      )
      queryClient.setQueryData<MixParamInfo[]>(
        [...MIX_PARAMS_QUERY_KEY, mixTargetKey(value.target)],
        (params) =>
          params?.map((info) =>
            info.param === value.param ? { ...info, value: value.value } : info,
          ),
      )
      if (end === undefined) return send(value)
      const key = mixValueKey(value)
      const id = drags.current.get(key) ?? newGestureId()
      if (end) drags.current.delete(key)
      else drags.current.set(key, id)
      send(value, { id, end })
    },
    [queryClient, send],
  )
}

/** A drag's id; crypto.randomUUID needs a secure page, which a phone on the church's network isn't. */
function newGestureId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
