import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

import { keptForCrash } from './keptForCrash'
import { refuseSoloInUse } from './refuseSoloInUse'
import { inConsoleTurn } from '../../../changes/consoleTurn'
import { MixingConflictError } from '../../../console/mixingErrors'
import { readConsoleValues } from '../../../console/readStripValues'
import { currentListen } from '../../../listen/currentListen'
import type { Listener, SoloState } from '../../../listen/types'
import { writeSoloValues } from '../../../listen/writeSoloValues'
import { currentConsole } from '../../../recordings/currentConsole'
import { checkSoloLoop } from '../../../soloLoop/checkSoloLoop'
import { soloLoopAddresses } from '../../../soloLoop/soloLoopAddresses'
import { getLevels } from '../../../tools/getLevels'

const MUTE = '/config/solo/mute'
/** The meters need this long to follow the solo bus. */
const SETTLE_MS = 400
/** Long enough to catch the loud part of a beat. */
const LOOK_MS = 900
const EVERY_MS = 50
const ROUNDS = 3
/** An input that falls this much each time the solo bus is muted carries it: music's own pauses don't keep step. */
const FALLS_DB = 20

export interface FoundLoop {
  /** The inputs the headphones come back on; empty when none does. */
  channels: number[]
  /** How far the quietest of them fell while the solo bus was muted. */
  fellDb: number | null
  /** What to put right on them before the loop is used. */
  problems: string[]
}

/**
 * Finds the inputs the console's headphones output is cabled into: the solo bus is muted three times for a second, and the
 * inputs that go quiet and come back each time are the loop. Nothing is soloed and no fader moves, so it can't feed
 * back and the hall hears nothing; whoever wears the headphones hears three short gaps.
 */
export async function findSoloLoop(
  by: Listener,
  personAgreed: boolean,
): Promise<FoundLoop> {
  const { session } = currentConsole()
  const { kind } = session.address
  if (kind !== 'xair') {
    throw new MixingConflictError(
      'This console sends its solo to the computer by itself: no loop is needed. audio_listen {solo} uses it.',
    )
  }
  return inConsoleTurn(async () => {
    if (currentListen()) {
      throw new MixingConflictError(
        'Someone is listening on the headphones now: wait until they are done.',
      )
    }
    const state = await refuseSoloInUse(session, personAgreed)
    const falls = new Map<number, number>()
    let before = await loudest()
    for (let round = 1; round <= ROUNDS; round++) {
      const during = await whileMuted(by, state, loudest)
      await sleep(SETTLE_MS)
      const after = await loudest()
      for (let ch = 1; ch <= 16; ch++) {
        const heard = Math.min(level(before, ch), level(after, ch))
        const fell = heard - level(during, ch)
        falls.set(ch, Math.min(falls.get(ch) ?? Number.POSITIVE_INFINITY, fell))
      }
      before = after
    }
    const channels = [...falls]
      .filter(([, fell]) => fell >= FALLS_DB)
      .map(([ch]) => ch)
    if (channels.length === 0 || channels.length > 2) {
      return { channels: [], fellDb: null, problems: [] }
    }
    const values = await readConsoleValues(
      session.driver,
      kind,
      soloLoopAddresses(kind, channels),
    )
    return {
      channels,
      fellDb: Math.round(
        Math.min(...channels.map((ch) => falls.get(ch) as number)),
      ),
      problems: checkSoloLoop((address) => values.get(address), kind, {
        channels,
      }).problems.map((problem) => problem.what),
    }
  })
}

async function whileMuted<T>(
  by: Listener,
  state: SoloState,
  run: () => Promise<T>,
): Promise<T> {
  const group = randomUUID()
  const reason = 'Finding which inputs the headphones come back on'
  const mute = async (value: 'ON' | 'OFF') => {
    const { failed } = await writeSoloValues(
      [{ address: MUTE, value }],
      by,
      reason,
      group,
    )
    if (failed)
      throw new MixingConflictError(`The console refused it: ${failed.error}`)
  }
  const forget = keptForCrash(by, state)
  try {
    await mute('ON')
    await sleep(SETTLE_MS)
    return await run()
  } finally {
    await mute('OFF')
    forget()
  }
}

/** Every strip's loudest level over a short look at the meters. */
async function loudest(): Promise<Map<string, number>> {
  const seen = new Map<string, number>()
  for (const until = Date.now() + LOOK_MS; Date.now() < until; ) {
    const { levels } = await getLevels()
    for (const [strip, db] of Object.entries(levels))
      seen.set(strip, Math.max(seen.get(strip) ?? -90, db))
    await sleep(EVERY_MS)
  }
  return seen
}

const level = (levels: Map<string, number>, channel: number) =>
  levels.get(`ch/${String(channel).padStart(2, '0')}`) ?? -90
