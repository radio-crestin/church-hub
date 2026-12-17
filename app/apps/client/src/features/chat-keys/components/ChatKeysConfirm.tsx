import { useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { createLogger } from '~/utils/logger'
import { takePcChatKeys } from '../service/takePcChatKeys'
import {
  holdUnprovenChatKeys,
  readUnprovenChatKeys,
  subscribeUnprovenChatKeys,
} from '../service/unprovenChatKeys'

const logger = createLogger('chat-keys')

/**
 * Asks before this device takes chat keys from a PC holding none of its
 * own (syncChatKeys): a reinstalled church PC, or a server answering as
 * it. Taken, the PC's keys become this device's and the phone app gives it
 * back the older ones; not now, nothing changes and nothing is given.
 */
export function ChatKeysConfirm() {
  const { t } = useTranslation('chat')
  const [taking, setTaking] = useState(false)
  const bundle = useSyncExternalStore(
    subscribeUnprovenChatKeys,
    readUnprovenChatKeys,
  )
  if (!bundle) return null
  const take = async () => {
    setTaking(true)
    try {
      await takePcChatKeys(bundle)
    } catch (error) {
      logger.warn('Could not take the PC’s chat keys', error)
    } finally {
      setTaking(false)
      holdUnprovenChatKeys(null)
    }
  }
  return (
    <ConfirmModal
      isOpen
      title={t('keys.confirm.title')}
      message={t('keys.confirm.message')}
      confirmLabel={t('keys.confirm.take')}
      cancelLabel={t('keys.confirm.notNow')}
      onConfirm={() => void take()}
      onCancel={() => holdUnprovenChatKeys(null)}
      isLoading={taking}
      testId="chat-keys-confirm"
    />
  )
}
