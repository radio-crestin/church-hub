import type { MixValue } from '~/features/mixing/types'
import { useNow } from '~/hooks/useNow'
import { useAutomationMutation } from './useAutomationMutation'
import { useAutomations } from './useAutomations'
import { endTry } from '../service/endTry'
import { startTry } from '../service/startTry'
import type { MixerRef } from '../types'

/** The try on the mixer: how many seconds are left (null: none runs), and how to start and end it. */
export function useTry() {
  const { data, dataUpdatedAt } = useAutomations()
  // The clock ticks once a second, so it may be behind the answer just read.
  const now = Math.max(useNow().getTime(), dataUpdatedAt)
  const start = useAutomationMutation(
    ({ mixer, values }: { mixer: MixerRef | null; values: MixValue[] }) =>
      startTry(mixer, values),
  )
  const end = useAutomationMutation((_: void) => endTry())
  const trying = data?.trying ?? null
  const left = trying
    ? Math.ceil((dataUpdatedAt + trying.endsInMs - now) / 1000)
    : 0
  return {
    mixer: trying?.mixer ?? null,
    secondsLeft: left > 0 ? left : null,
    start: start.mutate,
    end: end.mutate,
    isPending: start.isPending || end.isPending,
  }
}
