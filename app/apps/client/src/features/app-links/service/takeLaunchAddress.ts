import { invoke } from '@tauri-apps/api/core'
import { getCurrent } from '@tauri-apps/plugin-deep-link'

import { withoutChatKeys } from '~/features/chat-keys/service/withoutChatKeys'
import { addressToOpen, OPENED_LINK_KEY } from './addressToOpen'

/**
 * The page of the app the phone opened it for (a hub link tapped while it
 * wasn't running), or null: none, or one this run of the app already
 * opened (a reload, or a link that came while it ran).
 */
export async function takeLaunchAddress(): Promise<string | null> {
  // An iPhone started by the link tells the app itself, not the plugin
  // (app/tauri/src/launch_link).
  const link =
    (await getCurrent())?.[0] ?? (await invoke<string | null>('launch_link'))
  if (
    !link ||
    sessionStorage.getItem(OPENED_LINK_KEY) === withoutChatKeys(link)
  )
    return null
  return addressToOpen(link)
}
