import { connectToPc } from '~/features/public-app/service/connectToPc'
import { pageChurch } from '~/features/public-app/service/pageChurch'

/**
 * Tries the church computer again. When it answers, the app starts over on
 * it (the web app's start reaches it first); false while it is still off.
 */
export async function reconnectToChurchPc(): Promise<boolean> {
  const binding = pageChurch()
  if (!binding) return false
  const tunnel = await connectToPc(binding)
  if (!tunnel) return false
  tunnel.close()
  window.location.reload()
  return true
}
