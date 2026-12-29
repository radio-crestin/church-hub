import { mixingRequest } from '../../service/mixingRequest'
import type { PlaybackState } from '../types'

/** What plays through the console now, or null. Not a mixing tool's call: the first of those loads them all on the server (45 MB), and every page asks this. */
export function fetchPlayback(): Promise<PlaybackState | null> {
  return mixingRequest<PlaybackState | null>('playback')
}
