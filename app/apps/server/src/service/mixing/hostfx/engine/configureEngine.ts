import { activeEngineSlots } from './activeEngineSlots'
import { callEngine } from './callEngine'
import { engineSettings } from './engineSettings'

/** Tells a running engine this computer's settings again (a new interface, the voice isolator's files); a stopped one learns them as it starts. */
export async function configureEngine(): Promise<void> {
  if (activeEngineSlots.size === 0) return
  await callEngine('fx.configure', await engineSettings())
}
