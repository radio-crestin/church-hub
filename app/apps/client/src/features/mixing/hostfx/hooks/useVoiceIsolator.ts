import { useQuery } from '@tanstack/react-query'

import { readMixingTool } from '../../agents/service/readMixingTool'
import type { PlanText } from '../../types'
import { hostFxKey } from '../constants'

export interface VoiceIsolatorStatus {
  available: boolean
  installed: boolean
  installing: boolean
  error: string | null
  /** Why the download failed, for a person (`error` is the agents' English). */
  said: PlanText | null
}

/** Whether the voice isolator has its files on this computer. */
export function useVoiceIsolator() {
  return useQuery({
    queryKey: hostFxKey('voiceIsolator'),
    queryFn: () =>
      readMixingTool<VoiceIsolatorStatus>('host_fx_voice_isolator'),
  })
}
