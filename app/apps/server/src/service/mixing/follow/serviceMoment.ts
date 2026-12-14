import type { ServiceMoment } from './types'

let moment: ServiceMoment = { obsScene: null, songId: null }

export const getServiceMoment = (): ServiceMoment => moment

/** Records where the service is; true when that changed (the mix may have to follow). */
export function updateServiceMoment(change: Partial<ServiceMoment>): boolean {
  const next = { ...moment, ...change }
  const changed =
    next.obsScene !== moment.obsScene || next.songId !== moment.songId
  moment = next
  return changed
}
