import type { MixWriter } from '../../tools/types'

/** How Church Hub writes on its own (a recording that ended by itself puts its routing back). */
export function systemWriter(reason: string): MixWriter {
  return { source: 'automation', reason, userId: null }
}
