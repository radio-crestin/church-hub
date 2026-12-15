import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { MIX_STATE_QUERY_KEY } from '../constants'
import { applyMixValues } from '../service/applyMixValues'
import type { MixState, MixValue } from '../types'
import { applyToMixState } from '../utils/applyToMixState'
import { createLatestWriter } from '../utils/createLatestWriter'
import { mixingErrorKey } from '../utils/mixingErrorKey'
import { mixValueKey } from '../utils/mixValueKey'

const logger = createLogger('app:mixing')

/**
 * Writes a strip's fader or mute: shown at once, sent to the console as fast
 * as it answers (latest wins while a fader is dragged). A refused write is
 * said in a toast and the strips are read again.
 */
export function useMixWriter() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')

  const write = useMemo(
    () =>
      createLatestWriter<MixValue>(
        mixValueKey,
        (value) => applyMixValues([value]),
        (error) => {
          logger.warn('Mix write refused', { error: String(error) })
          showToast(t(mixingErrorKey(error)), 'error')
          void queryClient.invalidateQueries({ queryKey: MIX_STATE_QUERY_KEY })
        },
      ),
    [queryClient, showToast, t],
  )

  return useCallback(
    (value: MixValue) => {
      queryClient.setQueryData<MixState>(MIX_STATE_QUERY_KEY, (state) =>
        state ? applyToMixState(state, value) : state,
      )
      write(value)
    },
    [queryClient, write],
  )
}
