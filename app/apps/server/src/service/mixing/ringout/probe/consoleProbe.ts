import { MetersStaleError, meterEars } from './meterEars'
import { applyTracked } from '../../changes/applyTracked'
import { readMixValues } from '../../console/readMixValues'
import type { MixTarget, MixValue, StripTarget } from '../../types'
import type { LoopProbe } from '../engine/types'
import { notchChanges } from '../notches/notchChanges'
import { readOutputEq } from '../notches/readOutputEq'

export interface ConsoleProbe extends LoopProbe {
  /** The raised gain before the run, dB. */
  startDb: number
  stop(): void
}

export interface ConsoleProbeOptions {
  /** What is raised: the mic's send into the mix (its channel fader for the main), or the mix's own fader. */
  raise: MixTarget
  /** The mix whose EQ takes the notches. */
  output: StripTarget
  /** The mic's strip, as the meters name it ("ch/13"). */
  micStrip: string
  /** Every write is the person's who agreed, in one change set (`groupId`): one Undo takes the whole run back. */
  writer: {
    groupId: string
    reason: string
    userId: number | null
    agent: string | null
  }
  frameMs: number
  /** Told when the meters went quiet, before the read throws. */
  onStale: () => void
}

/**
 * The ring-out's hands and ears on the connected console. The gain steps are one gesture (one logged change from
 * where it was to where it ends) and the notches go in the same group; written as the operator's, unlocked, like a
 * console setup, so the assistant's rate limits don't break the steps and automation isn't held off afterwards.
 */
export async function consoleProbe(
  options: ConsoleProbeOptions,
): Promise<ConsoleProbe> {
  const { raise, writer } = options
  const eq = await readOutputEq(options.output)
  const [start] = await readMixValues([{ target: raise, param: 'level' }])
  const taken: number[] = []
  const write = async (
    changes: MixValue[],
    gesture?: { id: string; end: boolean },
  ) => {
    const result = await applyTracked({
      changes,
      source: 'operator',
      reason: writer.reason,
      groupId: writer.groupId,
      userId: writer.userId,
      agent: writer.agent,
      lock: false,
      ...(gesture && { gesture }),
    })
    if (result.failed) throw new Error(result.failed.error)
    if (result.skipped.length > 0) {
      throw new Error(
        `The console change was skipped: ${result.skipped[0]?.skipReason ?? 'refused'}`,
      )
    }
  }
  const ears = await meterEars(
    `ringout:${writer.groupId}`,
    options.micStrip,
    options.frameMs,
  )
  return {
    startDb: Number(start),
    async setLevel(db) {
      await write([{ target: raise, param: 'level', value: db }], {
        id: writer.groupId,
        end: false,
      })
      const [now] = await readMixValues([{ target: raise, param: 'level' }])
      return Number(now)
    },
    async read() {
      try {
        return await ears.read()
      } catch (error) {
        if (error instanceof MetersStaleError) options.onStale()
        throw error
      }
    },
    async notch(notch) {
      const planned = notchChanges(eq, notch, taken)
      await write(planned.changes)
      const band = planned.notch.band as number
      if (!taken.includes(band)) taken.push(band)
      return planned.notch
    },
    stop: ears.stop,
  }
}
