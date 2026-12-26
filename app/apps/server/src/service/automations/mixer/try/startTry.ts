import { endTry } from './endTry'
import { setRunningTry } from './runningTry'
import type { MixerRef } from '../../../mixing/mixers/types'
import type { MixValue } from '../../../mixing/types'
import { automationsChanged } from '../../automationsChanged'
import { mixerFor } from '../drivers/mixerFor'
import { inTurn } from '../inTurn'
import { compareValues, type MixPreview } from '../previewValues'

const TRY_MS = 30_000

/**
 * Sets an automation's values on its mixer for 30 seconds, then puts it back
 * by itself (endTry); a scene or song that comes on meanwhile puts it back
 * first. Returns what it changed and when it ends.
 */
export function startTry(
  mixer: MixerRef | null,
  values: MixValue[],
  userId: number | null,
): Promise<MixPreview & { endsAt: number }> {
  return inTurn(async () => {
    await endTry()
    const driver = mixerFor(mixer)
    const compared = await compareValues(driver, values)
    const changing = compared.filter(
      ({ changes, before }) => changes && before !== null,
    )
    const valueOf = (
      { target, param }: (typeof changing)[number],
      value: MixValue['value'] | null,
    ) => ({ target, param, value }) as MixValue
    if (changing.length > 0) {
      await driver.write({
        changes: changing.map((one) => valueOf(one, one.after)),
        reason: 'Trying an automation',
        userId,
      })
    }
    const endsAt = Date.now() + TRY_MS
    setRunningTry({
      mixer: { kind: driver.mixer.kind, id: driver.mixer.id },
      set: changing.map((one) => valueOf(one, one.after)),
      before: changing.map((one) => valueOf(one, one.before)),
      userId,
      endsAt,
      timer: setTimeout(() => void inTurn(endTry), TRY_MS),
    })
    automationsChanged()
    return { mixer: driver.mixer, values: compared, endsAt }
  })
}
