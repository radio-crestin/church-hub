/** Where the service is: what decides which mixer automations apply. */
export interface ServiceMoment {
  obsScene: string | null
  songId: number | null
}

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
