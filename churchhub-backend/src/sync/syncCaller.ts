import { noteDeviceSeen } from './noteDeviceSeen'
import { readCaller } from './readCaller'

/**
 * The caller and its church (readCaller), with a phone's or browser's call
 * noted as when it was last seen. Only the /sync routes: the /live routes
 * write no church state.
 */
export async function syncCaller(...args: Parameters<typeof readCaller>) {
  const { who, church } = await readCaller(...args)
  return { who, church: await noteDeviceSeen(args[1], church, who) }
}
