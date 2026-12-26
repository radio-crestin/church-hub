import type { ChurchState } from '../state/ChurchState'

/** The church's name as its owner set it, else its PC's. */
export function churchName(state: ChurchState): string {
  const server = state.devices.find((device) => device.isServer && !device.revokedAt)
  return state.profile?.name ?? server?.name ?? 'Church Hub'
}
