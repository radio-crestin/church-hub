import { AiMixingCopied } from './AiMixingCopied'
import { AiMixingOffer } from './AiMixingOffer'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { PlanText } from '../../types'

interface AiMixingCopyStatus {
  offered: boolean
  why: PlanText | null
  copied: { at: number; left: PlanText[] } | null
}

/** On a computer that used AI Mixing: its setup offered while the virtual mixer is empty, then what was copied. */
export function AiMixingSetup() {
  const { data } = useMixingTool<AiMixingCopyStatus>(
    'broadcast',
    'broadcast_ai_mixing',
  )
  if (data?.offered) return <AiMixingOffer why={data.why} />
  if (data?.copied) return <AiMixingCopied {...data.copied} />
  return null
}
