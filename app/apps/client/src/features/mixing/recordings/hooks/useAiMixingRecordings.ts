import { useQuery } from '@tanstack/react-query'

import { agentQueryKey } from '../../agents/constants'
import { readMixingTool } from '../../agents/service/readMixingTool'
import type { AiMixingScan } from '../types'

/** How often it looks again whether what holds the import back (a live service, a recording) is over. */
const HELD_LOOK_MS = 3000

/** Each one is listened to for any sound the first time, a silent one to its end: minutes for long ones. */
const LISTEN_MS = 10 * 60_000

/** AI Mixing's recordings on the computer running Church Hub, or in a folder copied there from another one. */
export function useAiMixingRecordings(folder?: string) {
  const input = folder ? { folder } : {}
  return useQuery({
    queryKey: agentQueryKey(
      'recordings',
      'recording_import_ai_mixing_scan',
      input,
    ),
    queryFn: () =>
      readMixingTool<AiMixingScan>(
        'recording_import_ai_mixing_scan',
        input,
        LISTEN_MS,
      ),
    refetchInterval: ({ state }) => (state.data?.hold ? HELD_LOOK_MS : false),
  })
}
