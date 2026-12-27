import { keyId } from './keyId'
import { getWebhook, listWebhooks, upsertWebhook } from '../../webhooks'
import type { AutomationProvider } from '../list/types'

export const webhookKey = (id: string) => `webhook:${id}`

/** The other apps told what happens here. */
export const webhookProvider: AutomationProvider = {
  kind: 'webhook',
  type: 'background',
  view: ['settings.edit'],
  change: 'settings.edit',
  list: () =>
    listWebhooks().map(({ id, name, events, isEnabled }) => ({
      key: webhookKey(id),
      what: { kind: 'webhook', name, events },
      enabled: isEnabled,
      problems: [],
    })),
  setEnabled: (key, isEnabled) => {
    const webhook = getWebhook(keyId(key))
    if (webhook) upsertWebhook({ isEnabled }, webhook)
  },
}
