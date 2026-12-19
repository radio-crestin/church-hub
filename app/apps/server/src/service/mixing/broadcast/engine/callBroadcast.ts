import { audioRequest } from '../../audio/audioSidecarClient'

/**
 * One `broadcast.*` action on the audio process (docs/audio-process.md),
 * which starts on first use. The real process on e2e servers too: its
 * practice card plays a band, so the mix has sound to work on.
 */
export function callBroadcast<T = unknown>(
  action: string,
  args: Record<string, unknown> = {},
  timeoutMs?: number,
): Promise<T> {
  return audioRequest<T>(`broadcast.${action}`, args, timeoutMs)
}
