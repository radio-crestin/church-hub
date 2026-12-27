import type { ObsSoundSource } from '../types'

/**
 * A saved choice as it is now: up to v0.1.119 it could be `ai-mixing`, the sound of AI Mixing's own source in OBS.
 * That is OBS's own sound: null.
 */
export function savedSource(value: unknown): ObsSoundSource | null {
  return value === 'church-hub' || value === 'mixer' ? value : null
}
