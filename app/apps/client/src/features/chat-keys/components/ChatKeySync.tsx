import { useEffect } from 'react'

import { ChatKeysConfirm } from './ChatKeysConfirm'
import { useChatKeysOfPc } from '../hooks/useChatKeysOfPc'
import { forgetPcWindowChatKeys } from '../service/forgetPcWindowChatKeys'

/**
 * Keeps this device's chat keys in step with the PC's, for a user who may
 * chat: at every connection (the socket opening asks again) and when the
 * PC makes a new generation (chat_keys_changed). A page
 * without WebCrypto (plain http on the church Wi-Fi) keeps none, and the
 * PC's own window none either: it drops any copy an older version kept.
 * A PC holding none of this device's keys waits for the user (ChatKeysConfirm).
 */
export function ChatKeySync() {
  useEffect(forgetPcWindowChatKeys, [])
  useChatKeysOfPc()
  return <ChatKeysConfirm />
}
