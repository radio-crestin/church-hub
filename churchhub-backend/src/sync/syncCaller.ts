import { clearStalePrefixes } from './clearStalePrefixes'
import { moveOffSharedPath } from './read/moveOffSharedPath'
import { readCaller } from './readCaller'

/**
 * The caller and its church (readCaller), with what is left under the
 * paths the church moved away from deleted (clearStalePrefixes), and a
 * church from before devices had read addresses of their own moved off the
 * shared one (moveOffSharedPath). Only the /sync routes.
 */
export async function syncCaller(...args: Parameters<typeof readCaller>) {
  const { who, church: found } = await readCaller(...args)
  const church = found.state.ownReadAddresses ? found : await moveOffSharedPath(args[1], found)
  if (church.state.stalePrefixes?.length) {
    await clearStalePrefixes(args[1], church.state.id)
  }
  return { who, church }
}
