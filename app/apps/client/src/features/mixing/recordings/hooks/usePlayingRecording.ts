import { useQuery } from '@tanstack/react-query'

import { hasChurchPc } from '~/features/app-runtime'
import { usePermissions } from '~/provider/permissions-provider'
import { PLAYBACK_QUERY_KEY } from '../../agents/constants'
import { fetchPlayback } from '../service/fetchPlayback'

/** The recording that plays or is paused, on any page: read again when a `playback` ping says it changed. Null once it ends. */
export function usePlayingRecording() {
  const { hasPermission } = usePermissions()
  const { data: playback } = useQuery({
    queryKey: PLAYBACK_QUERY_KEY,
    queryFn: fetchPlayback,
    enabled: hasChurchPc() && hasPermission('mixing.view'),
  })
  return playback?.recordingId &&
    (playback.status === 'playing' || playback.status === 'paused')
    ? { ...playback, recordingId: playback.recordingId }
    : null
}
