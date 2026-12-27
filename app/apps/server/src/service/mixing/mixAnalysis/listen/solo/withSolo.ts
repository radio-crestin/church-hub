import { setTimeout as sleep } from 'node:timers/promises'
import { soloSwitchAddress } from '@church-hub/mixer-osc'

import { refuseSoloInUse } from './refuseSoloInUse'
import type { Permission } from '../../../../users'
import { inConsoleTurn } from '../../../changes/consoleTurn'
import { connectedSession } from '../../../console/consoleConnection'
import { MixingConflictError } from '../../../console/mixingErrors'
import { beginListen } from '../../../listen/beginListen'
import { capturesNow } from '../../../listen/capturesNow'
import { currentListen } from '../../../listen/currentListen'
import { endListen } from '../../../listen/endListen'
import { readSoloState } from '../../../listen/readSoloState'
import { soloedIn } from '../../../listen/soloedIn'
import type { ListenMode } from '../../../listen/types'

/** The solo takes a moment to settle on the console before it is worth hearing. */
const SETTLE_MS = 400

export interface SoloFor {
  strip: string
  mode: ListenMode | null
  userId: number | null
  agent: string | null
  permissions: readonly Permission[]
  personAgreed: boolean
}

/**
 * Solos one strip alone while `run` takes its sound, then puts every solo and solo setting back as they were, also
 * when it fails or is stopped; after a crash, endInterruptedSolo does. A listen that is on already is never taken over, and
 * what was taken while a person soloed something else is thrown away: it would be passed off as the strip.
 */
export async function withSolo<T>(
  { strip, mode, userId, agent, permissions, personAgreed }: SoloFor,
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
      // Asked again: someone may have soloed something while the USB was being set.
      await refuseSoloInUse(connectedSession(), personAgreed)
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
    const taken = await run()
    await checkStillAlone(mine as string, warnings)
    return taken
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

/** The solo is still the capture's own at its end: refused when a person took the headphones over, said when they added to it. */
async function checkStillAlone(mine: string, warnings: string[]) {
  const now = currentListen()
  const session = connectedSession()
  const state = await readSoloState(session)
  const isOn = (address: string) =>
    state.switches.some((s) => s.address === address && s.value === 'ON')
  if (now?.id !== mine || !isOn(soloSwitchAddress(now.soloSwitch))) {
    throw new MixingConflictError(
      `Someone changed what is soloed while it was listening${now && now.id !== mine ? ` (they listen to ${now.label} now)` : ''}: what came in isn't only what you asked for, so it isn't given. Ask them before you listen again.`,
    )
  }
  const others = soloedIn(state, session.address.kind).filter(
    (label) => label !== now.label,
  )
  if (others.length > 0) {
    warnings.push(
      `${others.join(', ')} ended up soloed too: part of this can be theirs.`,
    )
  }
}
