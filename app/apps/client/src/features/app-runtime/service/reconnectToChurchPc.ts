import { getChurchBinding } from '~/features/public-app/service/churchBinding'
import { connectToPc } from '~/features/public-app/service/connectToPc'

/**
 * Tries the church computer again. When it answers, the app starts over on
 * it (the web app's start reaches it first); false while it is still off.
 */
export async function reconnectToChurchPc(): Promise<boolean> {
  const binding = getChurchBinding()
  if (!binding) return false
  const tunnel = await connectToPc(binding)
  if (!tunnel) return false
  tunnel.close()
  window.location.reload()
  return true
}
