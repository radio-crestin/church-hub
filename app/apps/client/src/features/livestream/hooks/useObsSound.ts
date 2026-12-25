import { useMixingTool } from '~/features/mixing/agents/hooks/useMixingTool'
import { useMixingToolAction } from '~/features/mixing/agents/hooks/useMixingToolAction'
import { useMixingSubscription } from '~/features/mixing/hooks/useMixingSubscription'
import type { PlanText } from '~/features/mixing/types'

/** Whose sound OBS plays: Church Hub's broadcast mix, an input straight from the mixer, or AI Mixing's own source. */
export type ObsSoundSource = 'church-hub' | 'mixer' | 'ai-mixing'

export interface ObsSound {
  /** null: OBS plays none of them. */
  source: ObsSoundSource | null
  choices: ObsSoundSource[]
  obsConnected: boolean
  /** A service is live: a choice waits until that ends. */
  live: boolean
  waiting: ObsSoundSource | null
  /** Why Church Hub's mix has no sound for OBS now, or couldn't be set in it. */
  problem: PlanText | null
  /** What brings sound of its own into an OBS nobody let Church Hub set yet; null once someone did. */
  own: { name: string; mixer: boolean }[] | null
  /** Since when Church Hub sets OBS's sound (Unix ms): OBS can be put back as it was. */
  setSince: number | null
  /** When AI Mixing's virtual mixer was copied here, and what of it wasn't. */
  broughtOver: { at: number; left: PlanText[] } | null
}

/** The server gives OBS 15 s to play Church Hub's mix, and takes a moment around it. */
const SWITCH_TIMEOUT_MS = 40_000

/** Whose sound OBS plays, kept fresh; the switch to another, and OBS put back as it was. */
export function useObsSound(enabled: boolean) {
  // Only screens that ask hear of the mix: a service gone live, a switch made elsewhere.
  useMixingSubscription()
  const sound = useMixingTool<ObsSound>('broadcast', 'obs_sound', {}, enabled)
  const change = useMixingToolAction<{ source: ObsSoundSource }, ObsSound>(
    'broadcast',
    'obs_sound_set',
    { timeoutMs: SWITCH_TIMEOUT_MS },
  )
  const putBack = useMixingToolAction<object, ObsSound>(
    'broadcast',
    'obs_sound_put_back',
    { timeoutMs: SWITCH_TIMEOUT_MS },
  )
  return { sound, change, putBack }
}
