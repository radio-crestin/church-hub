import { clearStalePrefixes } from './clearStalePrefixes'
import { readCaller } from './readCaller'

/**
 * The caller and its church (readCaller), with what is left under the
 * paths the church moved away from deleted (clearStalePrefixes). Only the
 * /sync routes.
 */
export async function syncCaller(...args: Parameters<typeof readCaller>) {
  const { who, church } = await readCaller(...args)
  if (church.state.stalePrefixes?.length) {
    await clearStalePrefixes(args[1], church.state.id)
  }
  return { who, church }
}
