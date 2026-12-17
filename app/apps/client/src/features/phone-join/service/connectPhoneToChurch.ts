import { WEB_APP_API_ORIGIN } from '~/config'
import { keepChatKeysOfJoin } from '~/features/chat-keys/service/keepChatKeysOfJoin'
import { connectToPc } from '~/features/public-app/service/connectToPc'
import { setApiUrl } from '~/service/api-url'
import { keepJoinedDevice } from './joinedDevice'
import type { Invite } from './lookUpInvite'

/**
 * Connects the phone to the invite's church computer, as the web app
 * joins it: over WebRTC through the computer's room, signed in with the
 * device token as the invite's user. From then on the app reaches that
 * computer through its room (the address only the tunnel answers) and
 * signs in with the token at every start; the chat keys the invite
 * brought are kept, now that the computer accepted its token. False: the computer didn't
 * answer, or refused the device.
 */
export async function connectPhoneToChurch(invite: Invite): Promise<boolean> {
  const tunnel = await connectToPc({
    pcSignalId: invite.room,
    relayUrl: invite.relayUrl,
    token: invite.token,
  })
  if (!tunnel) return false
  tunnel.close()
  await keepChatKeysOfJoin(invite.churchId, invite.serviceUrl)
  const pairing = new URLSearchParams({
    remote: invite.room,
    relay: invite.relayUrl,
  })
  setApiUrl(`${WEB_APP_API_ORIGIN}#${pairing}`)
  keepJoinedDevice({ token: invite.token, churchName: invite.churchName })
  return true
}
