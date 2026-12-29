import { causeReason } from './causeReason'
import type { MixerDriver } from './drivers/types'
import { recordMixerStep } from './recordMixerStep'
import { getServiceMoment } from './serviceMoment'
import { activeAutomations } from './step/activeAutomations'
import { mixerMemory } from './step/mixerMemory'
import { planStep } from './step/planStep'
import { rememberStep } from './step/rememberStep'
import type { MixerMemory, WantedValue } from './step/types'
import { wantedStamp, wantedValues } from './step/wantedValues'
import { mixValueKey } from '../../mixing/changes/mixValueKey'
import type { TrackedResult } from '../../mixing/changes/types'
import type { MixParamValue, MixValue } from '../../mixing/types'
import type { MixerAutomation, RunCause } from '../types'

const keyOf = ({ target, param }: MixValue) => mixValueKey(target, param)

/** The values this moment may change: those newly wanted, and those nothing sets any more. */
function touchedValues(
  wanted: Map<string, WantedValue>,
  memory: MixerMemory,
): MixValue[] {
  const begun = [...wanted].flatMap(([key, entry]) =>
    memory.set.get(key)?.stamp === wantedStamp(entry) ? [] : [entry.value],
  )
  const ended = [...memory.before].flatMap(([key, value]) =>
    wanted.has(key) ? [] : [value],
  )
  return [...begun, ...ended]
}

async function readNow(
  driver: MixerDriver,
  values: MixValue[],
): Promise<Map<string, MixParamValue | null>> {
  const now = await driver.read(values)
  return new Map(values.map((value, i) => [keyOf(value), now[i] ?? null]))
}

/** What the mixer took, by value, and what it didn't. */
function outcomeOf(writes: MixValue[], result: TrackedResult | null) {
  const wrote = new Map<string, MixParamValue>()
  for (const { change, after } of result?.applied ?? []) {
    wrote.set(keyOf(change), after ?? change.value)
  }
  const refused = new Set(result?.skipped.map(({ change }) => keyOf(change)))
  const missed = new Set(
    writes
      .map(keyOf)
      .filter((key) => refused.has(key) || (result?.failed && !wrote.has(key))),
  )
  return { wrote, missed }
}

/** The settings that went with each model the step replaced (a WING's), by the model's key, as they were. */
function resetsOf(result: TrackedResult | null): Map<string, MixValue[]> {
  const applied = result?.applied ?? []
  const keys = new Map(applied.map(({ id, change }) => [id, keyOf(change)]))
  const resets = new Map<string, MixValue[]>()
  for (const { change, before, after, resetOf, setting } of applied) {
    const key = resetOf === null ? undefined : keys.get(resetOf)
    if (key === undefined || after !== null || before === null) continue
    const value = { ...change, value: before, ...(setting && { setting }) }
    resets.set(key, [...(resets.get(key) ?? []), value])
  }
  return resets
}

/** Brings one mixer to what the automations want at this moment, as one change group, and notes it. */
export async function stepMixer(
  driver: MixerDriver,
  automations: MixerAutomation[],
  cause: RunCause,
): Promise<void> {
  const memory = mixerMemory(driver.mixer)
  const active = activeAutomations(
    automations,
    getServiceMoment(),
    driver.mixer,
  )
  const wanted = await wantedValues(active, driver)
  const was = await readNow(driver, touchedValues(wanted, memory))
  const { writes: planned, leftAlone } = planStep(wanted, memory, was)
  const writes = await driver.taken(planned)
  const result =
    writes.length > 0
      ? await driver.write({ changes: writes, reason: causeReason(cause) })
      : null
  const { wrote, missed } = outcomeOf(writes, result)
  recordMixerStep({
    cause,
    mixer: driver.mixer,
    before: memory.active,
    after: active,
    result,
    leftAlone,
    missed: missed.size,
  })
  rememberStep(
    memory,
    { wanted, active, was, wrote, missed, resets: resetsOf(result) },
    keyOf,
  )
}
