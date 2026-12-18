import { fxReturnTarget } from './fxReturnTarget'
import { xairFxReturnStrip } from './xairFxReturnStrip'
import type { EngineMapping, HostFxRequest } from '../types'

/** The X Air strip a slot's effect comes back on: the insert's channel, the send's return channel, 17 the aux return, 21-24 an FX return. */
export function xairReturnStrip(slot: {
  engine: EngineMapping
  request: HostFxRequest
}): number {
  const request = slot.request
  if (request.kind === 'insert' && request.channel !== undefined)
    return request.channel
  const fx = fxReturnTarget(request)
  if (fx !== undefined) return xairFxReturnStrip(fx)
  if (request.returnTo === 'aux') return 17
  if (typeof request.returnTo === 'number') return request.returnTo
  return Math.min(slot.engine.outputs[0] ?? 17, 17)
}
