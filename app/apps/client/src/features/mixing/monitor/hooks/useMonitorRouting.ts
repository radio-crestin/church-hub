import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { MONITOR_QUERY_KEY } from '../../constants'
import { MixingRequestError } from '../../service/MixingRequestError'
import { mixingErrorKey } from '../../utils/mixingErrorKey'
import { applyMonitorRoute } from '../service/applyMonitorRoute'
import { planMonitorRoute } from '../service/planMonitorRoute'
import { releaseMonitorRoute } from '../service/releaseMonitorRoute'
import type { MonitorMixRef, MonitorPlan } from '../types'

/**
 * Putting a mix on the console's USB for Monitor audio: plan it (shown
 * before anything changes), apply the plan, or release a mix routed here.
 * A refusal is said in a toast, in the server's words.
 */
export function useMonitorRouting(consoleId: string | undefined) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  const [plan, setPlan] = useState<{
    mix: MonitorMixRef
    plan: MonitorPlan
  } | null>(null)
  const onError = (error: unknown) =>
    showToast(
      error instanceof MixingRequestError && error.status === 400
        ? error.message
        : t(mixingErrorKey(error)),
      'error',
    )
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: MONITOR_QUERY_KEY })

  const planning = useMutation({
    mutationFn: (mix: MonitorMixRef) =>
      planMonitorRoute(consoleId ?? '', mix).then((p) => ({ mix, plan: p })),
    onSuccess: setPlan,
    onError,
  })
  const applying = useMutation({
    mutationFn: (mix: MonitorMixRef) => applyMonitorRoute(consoleId ?? '', mix),
    scope: { id: 'monitor-routing' },
    onSuccess: () => setPlan(null),
    onError,
    onSettled: refresh,
  })
  const releasing = useMutation({
    mutationFn: (mix: MonitorMixRef) =>
      releaseMonitorRoute(consoleId ?? '', mix),
    scope: { id: 'monitor-routing' },
    onError,
    onSettled: refresh,
  })
  return {
    plan,
    cancelPlan: () => setPlan(null),
    planRoute: planning.mutate,
    planningKey: planning.isPending ? planning.variables : null,
    apply: applying.mutate,
    applying: applying.isPending,
    release: releasing.mutate,
    releasing: releasing.isPending,
  }
}
