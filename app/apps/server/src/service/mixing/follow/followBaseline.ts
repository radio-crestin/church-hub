import type { MixValue } from '../types'

/**
 * What the console had before an override first set a value the default mix
 * doesn't: written back when no layer sets it any more (leaving an override
 * goes back to how it was). Keyed by mixValueKey. Forgotten when the mixer
 * disconnects: another console, or the same one changed while away.
 */
export const followBaseline = new Map<string, MixValue>()
