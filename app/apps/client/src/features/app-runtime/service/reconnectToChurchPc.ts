import { connectToPc } from '~/features/public-app/service/connectToPc'
import { pageChurch } from '~/features/public-app/service/pageChurch'
import { lookForChurchPc } from './followChurchPc'

/**
 * Tries the church computer again. When it answers, the app starts over on
 * it (its start reaches the computer first), on the phone app once what was
 * changed here is sent; false while it is still off.
 */
export async function reconnectToChurchPc(): Promise<boolean> {
  const looked = lookForChurchPc()
  if (looked) return looked
  const binding = pageChurch()
  if (!binding) return false
  const tunnel = await connectToPc(binding)
  if (!tunnel) return false
  tunnel.close()
  window.location.reload()
  return true
}
