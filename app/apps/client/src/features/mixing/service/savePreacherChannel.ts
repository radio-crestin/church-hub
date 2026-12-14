import { mixingRequest } from './mixingRequest'
import type { MixingSafety } from '../types'

/** The channel automation and the assistant never mute or turn down; null for none. */
export function savePreacherChannel(
  preacherChannel: number | null,
): Promise<MixingSafety> {
  return mixingRequest<MixingSafety>('safety', { preacherChannel }, 'PUT')
}
