import { setTimeout as sleep } from 'node:timers/promises'

import type { Permission } from '../../../../users'
import { inConsoleTurn } from '../../../changes/consoleTurn'
import { MixingConflictError } from '../../../console/mixingErrors'
import { beginListen } from '../../../listen/beginListen'
import { capturesNow } from '../../../listen/capturesNow'
import { currentListen } from '../../../listen/currentListen'
import { endListen } from '../../../listen/endListen'
import type { ListenMode } from '../../../listen/types'

/** The solo takes a moment to settle on the console before it is worth hearing. */
const SETTLE_MS = 400

export interface SoloFor {
  strip: string
  mode: ListenMode | null
  userId: number | null
  agent: string | null
  permissions: readonly Permission[]
}

/**
 * Solos one strip alone while `run` takes its sound, then puts every solo and solo setting back as they were, also
 * when it fails or is stopped; after a crash, endInterruptedSolo does. A listen that is on already is never taken over.
 */
export async function withSolo<T>(
  { strip, mode, userId, agent, permissions }: SoloFor,
  run: () => Promise<T>,
  warnings: string[],
): Promise<T> {
  let mine: string | undefined
  try {
    await inConsoleTurn(async () => {
      const held = currentListen()
      if (held) {
        throw new MixingConflictError(
          `${held.label} is being listened to on the headphones now (${held.by.agent ?? 'someone in Mixing'}): wait until it ends, or ask them.`,
        )
      }
      try {
        await beginListen(
          strip,
          mode,
          { userId, agent, forCapture: true },
          permissions,
        )
      } finally {
        // Kept before its first write: one the console refused midway is put back too.
        mine = currentListen()?.id
        if (mine) capturesNow.add(mine)
      }
    })
    await sleep(SETTLE_MS)
    return await run()
  } finally {
    if (mine) capturesNow.delete(mine)
    await inConsoleTurn(async () => {
      const now = currentListen()
      if (!now || now.id !== mine) return
      const { restoreFailed } = await endListen(now)
      if (restoreFailed.length > 0) {
        warnings.push(
          `Some solos didn't go back: ${restoreFailed.join(', ')}. Stopping the listen in Mixing tries again.`,
        )
      }
    })
  }
}
