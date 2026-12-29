import { keyedQueue } from '../../hostfx/locks/keyedQueue'
import type { MixerRef } from '../types'

const queue = keyedQueue()

/**
 * Runs `step` once the mixer's earlier switches, saves and deletes of its
 * configurations are done: each reads which one the mixer is on and how it
 * sounds, so two people at once can't keep a half-switched mixer as the
 * default one. Taken outside a console turn (never the other way round).
 */
export const inConfigurationTurn = <T>(
  { id }: MixerRef,
  step: () => Promise<T>,
): Promise<T> => queue(id, step)
