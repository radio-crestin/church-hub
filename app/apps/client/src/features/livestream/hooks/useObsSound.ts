import { useMixingTool } from '~/features/mixing/agents/hooks/useMixingTool'
import { useMixingToolAction } from '~/features/mixing/agents/hooks/useMixingToolAction'
import { useMixingSubscription } from '~/features/mixing/hooks/useMixingSubscription'
import type { PlanText } from '~/features/mixing/types'

/** Whose sound OBS plays: AI Mixing's own source there, or Church Hub's broadcast mix. */
export type ObsSoundSource = 'ai-mixing' | 'church-hub'

export interface ObsSound {
  source: ObsSoundSource
  /** One alone: there is nothing to choose on this computer. */
  choices: ObsSoundSource[]
  obsConnected: boolean
  live: boolean
  /** When AI Mixing's virtual mixer was copied here, and what of it wasn't. */
  broughtOver: { at: number; left: PlanText[] } | null
}

/** The server gives OBS 15 s to play Church Hub's mix, and takes a moment around it. */
const SWITCH_TIMEOUT_MS = 40_000

/** Whose sound OBS plays, kept fresh, and the switch to another. */
export function useObsSound(enabled: boolean) {
  // Only screens that ask hear of the mix: a service gone live, a switch made elsewhere.
  useMixingSubscription()
  const sound = useMixingTool<ObsSound>('broadcast', 'obs_sound', {}, enabled)
  const change = useMixingToolAction<{ source: ObsSoundSource }, ObsSound>(
    'broadcast',
    'obs_sound_set',
    { timeoutMs: SWITCH_TIMEOUT_MS },
  )
  return { sound, change }
}
