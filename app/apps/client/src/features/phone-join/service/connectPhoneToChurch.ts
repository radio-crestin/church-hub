import { WEB_APP_API_ORIGIN } from '~/config'
import { keepChatKeysOfJoin } from '~/features/chat-keys/service/keepChatKeysOfJoin'
import {
  type ChurchBinding,
  saveChurchBinding,
} from '~/features/public-app/service/churchBinding'
import { setApiUrl } from '~/service/api-url'
import { keepJoinedDevice } from './joinedDevice'

/**
 * Makes the invite's church the one the phone opens, now that Church Hub
 * Cloud accepted the invite: its device, and the chat keys it brought, are
 * kept. The app then starts on the church's computer, or on its own copy
 * of the church with the computer off (startPhoneChurch).
 */
export async function connectPhoneToChurch(
  church: ChurchBinding,
): Promise<void> {
  const { token, churchName, pcSignalId, relayUrl } = church
  await keepChatKeysOfJoin(church.churchId, church.serviceUrl)
  const pairing = new URLSearchParams(
    pcSignalId ? { remote: pcSignalId, relay: relayUrl } : {},
  )
  setApiUrl(`${WEB_APP_API_ORIGIN}#${pairing}`)
  saveChurchBinding(church)
  keepJoinedDevice({ token, churchName, church })
}
