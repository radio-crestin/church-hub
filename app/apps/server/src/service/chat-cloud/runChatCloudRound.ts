import { readChatCloudState } from './chatCloudState'
import { setChatCloudStatus } from './chatCloudStatus'
import { CHAT_CLOUD_WAIT_SECONDS } from './constants'
import { loadChatCryptoKeys } from './loadChatCryptoKeys'
import { pullChatMessages } from './pullChatMessages'
import { pushChatMessages } from './pushChatMessages'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/** How a round went: what the bridge does next. */
export type RoundOutcome = 'again' | 'idle' | 'retry' | 'changed'

/**
 * One round of the bridge: sends what is new here, then reads what is new
 * in the log (a long poll, cut short by `signal`).
 */
export async function runChatCloudRound(
  signal: AbortSignal,
): Promise<RoundOutcome> {
  const identity = await getCloudIdentity()
  const keys = identity && (await loadChatCryptoKeys())
  if (!identity || !keys) {
    setChatCloudStatus('unlinked')
    return 'idle'
  }
  const state = readChatCloudState(identity.churchId)
  const pushed = await pushChatMessages(identity, keys, state)
  if (pushed?.ok === false) {
    if (pushed.reason === 'off') setChatCloudStatus('off')
    return pushed.reason === 'off' ? 'idle' : 'retry'
  }
  const pulled = await pullChatMessages(
    identity,
    keys,
    state,
    CHAT_CLOUD_WAIT_SECONDS,
    signal,
  )
  setChatCloudStatus(pulled === 'off' ? 'off' : 'on')
  if (pulled === 'off') return 'idle'
  if (pulled === 'retry') return 'retry'
  return pulled === 'changed' ? 'changed' : 'again'
}
