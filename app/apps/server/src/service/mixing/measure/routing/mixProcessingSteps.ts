import { parameterMeta } from '../../console/consoleParameters'
import { readMixValues } from '../../console/readMixValues'
import type { ConsoleKind } from '../../types'
import { stripLabel } from '../stripLabel'
import type { MeasureStep } from '../types'

/**
 * The measured mix's processing out of the path: dynamics and insert, and
 * for a sweep its EQ (a verification measures the EQ that holds the
 * corrections, and warns when it is off). A linked pair gives both buses.
 */
export async function mixProcessingSteps(
  kind: ConsoleKind,
  prefixes: string[],
  measurement: 'sweep' | 'verification',
): Promise<{ steps: MeasureStep[]; warnings: string[] }> {
  const has = (address: string) => parameterMeta(kind, address) !== undefined
  const steps: MeasureStep[] = []
  const warnings: string[] = []
  for (const prefix of prefixes) {
    const label = stripLabel(prefix)
    const eq = `${prefix}/eq/on`
    if (measurement === 'sweep' && has(eq)) {
      steps.push({
        address: eq,
        value: false,
        purpose: `${label} EQ off for the sweep`,
      })
    }
    for (const [tail, what] of [
      ['dyn/on', 'dynamics'],
      ['insert/on', 'insert'],
    ]) {
      const address = `${prefix}/${tail}`
      if (has(address))
        steps.push({ address, value: false, purpose: `${label} ${what} off` })
    }
    if (measurement === 'verification' && has(eq)) {
      const [on] = await readMixValues([
        { target: { kind: 'console' }, param: eq },
      ])
      if (on === false) {
        warnings.push(
          `${label}'s EQ is off: the verification measures without the corrections it should check.`,
        )
      }
    }
  }
  return { steps, warnings }
}
