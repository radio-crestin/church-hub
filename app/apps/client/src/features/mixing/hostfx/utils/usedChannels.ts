import type { SlotRouting } from '../types'

/** The channels the slots come back on or sit in; 0 stands for the X Air's aux return. */
export function usedChannels(slots: SlotRouting[]): number[] {
  return slots.flatMap(({ request }) => {
    if (request.kind === 'insert')
      return request.channel ? [request.channel] : []
    if (request.returnTo === 'aux') return [0]
    if (typeof request.returnTo !== 'number') return []
    return request.stereo
      ? [request.returnTo, request.returnTo + 1]
      : [request.returnTo]
  })
}
