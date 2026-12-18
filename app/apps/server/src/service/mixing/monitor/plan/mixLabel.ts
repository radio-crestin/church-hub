import type { MixRef } from '../types'

/** "Main L/R", "Bus 3 'Iosif IEM'" */
export function mixLabel(mix: MixRef, busName?: string): string {
  if (mix.kind === 'main') return 'Main L/R'
  return busName ? `Bus ${mix.number} '${busName}'` : `Bus ${mix.number}`
}
