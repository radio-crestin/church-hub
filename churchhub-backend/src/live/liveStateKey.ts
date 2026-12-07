/** Where a church's sealed live state lives in the (private) states bucket. */
export function liveStateKey(churchId: string): string {
  return `live/${churchId}.bin`
}

/** What the live states are sealed for: a key of their own (stateCipherKey). */
export const LIVE_STATE_INFO = 'church-hub-live-state-v1'
