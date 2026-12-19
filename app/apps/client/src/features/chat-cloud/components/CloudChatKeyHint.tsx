import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import {
  cloudChatVersion,
  readCloudChat,
  subscribeCloudChat,
} from '../service/cloudChatStore'

/**
 * With the PC off: says why this device's messages wait, when the church's
 * chat key changed and this device doesn't have the new one yet. Shows
 * nothing otherwise.
 */
export function CloudChatKeyHint() {
  const { t } = useTranslation('chat')
  useSyncExternalStore(subscribeCloudChat, cloudChatVersion)
  if (!readCloudChat().staleKey) return null
  return (
    <p data-testid="chat-cloud-key-hint" className="text-sm text-fg-label">
      {t('cloud.staleKey')}
    </p>
  )
}
