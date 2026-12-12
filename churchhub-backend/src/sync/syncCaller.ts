import { clearStalePrefixes } from './clearStalePrefixes'
import { noteDeviceSeen } from './noteDeviceSeen'
import { readCaller } from './readCaller'

/**
 * The caller and its church (readCaller), with a phone's or browser's call
 * noted as when it was last seen, and what is left under the paths the
 * church moved away from deleted (clearStalePrefixes). Only the /sync routes:
 * the /live routes write no church state.
 */
export async function syncCaller(...args: Parameters<typeof readCaller>) {
  const { who, church } = await readCaller(...args)
  if (church.state.stalePrefixes?.length) {
    await clearStalePrefixes(args[1], church.state.id)
  }
  return { who, church: await noteDeviceSeen(args[1], church, who) }
}
