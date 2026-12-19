import { FALLBACK_NAME } from '../../hostfx/plan/fallbackPlate'
import type { FxPlan, HostFxSlotPlan } from '../types'

/**
 * A console slot whose send a Host FX effect took over: the plate stays set
 * up as the fallback (its return muted, unmuted if the computer stops); the
 * others are spare (their return muted, their effect left as it is).
 */
export function hostMixerSlot(f: FxPlan, hostFx: HostFxSlotPlan[]): FxPlan {
  const host = hostFx.find((h) => h.replaces === f.slot)
  if (!host) return f
  const onOwnReturn = f.returns.length === 1 && host.returns[0] === f.returns[0]
  if (f.feeds === 'vocal-plate')
    return {
      ...f,
      name: FALLBACK_NAME,
      fallback: true,
      why: onOwnReturn
        ? `kept on the console, fed by the same send; the computer's plate plays on its return (from USB): if the computer or its USB drops mid-service, switch that return's USB off and it plays the console's plate again, with the same EQ and sends`
        : `kept on the console, fed by the same send, its return muted: if the computer or its USB drops mid-service, unmute it and the vocals have their reverb back at once`,
    }
  return {
    ...f,
    use: 'spare',
    name: `FX${f.slot} Spare`,
    type: '',
    params: [],
    returnEq: [],
    why: `the computer's ${host.name} plays this send now: the slot is free (${onOwnReturn ? `its return plays the computer's ${host.name}` : 'its return muted'}, its effect left as it was)`,
  }
}
