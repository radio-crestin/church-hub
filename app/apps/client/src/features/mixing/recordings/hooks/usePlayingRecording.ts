import { hasChurchPc } from '~/features/app-runtime'
import { usePermissions } from '~/provider/permissions-provider'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { PlaybackState } from '../types'

/** The recording that plays or is paused, on any page: read again when a `playback` ping says it changed. Null once it ends. */
export function usePlayingRecording() {
  const { hasPermission } = usePermissions()
  const { data } = useMixingTool<{ playback: PlaybackState | null }>(
    'recordings',
    'playback_status',
    {},
    hasChurchPc() && hasPermission('mixing.view'),
  )
  const playback = data?.playback
  return playback?.recordingId &&
    (playback.status === 'playing' || playback.status === 'paused')
    ? { ...playback, recordingId: playback.recordingId }
    : null
}
