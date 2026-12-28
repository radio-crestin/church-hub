import { deleteSetting, getSetting, upsertSetting } from '../../settings'

const KEY = 'livestream_message_template'

/** What a church that wrote no message of its own shares. */
export const DEFAULT_MESSAGE_TEMPLATE = '{day} {date}\n{link}'
export const MESSAGE_TEMPLATE_MAX = 2000

export function getMessageTemplate(): string {
  return getSetting('app_settings', KEY)?.value ?? DEFAULT_MESSAGE_TEMPLATE
}

/** Saves the church's message; an empty one goes back to the default. */
export function saveMessageTemplate(template: string): string {
  const text = template.trim()
  if (!text || text === DEFAULT_MESSAGE_TEMPLATE) {
    deleteSetting('app_settings', KEY)
  } else {
    const result = upsertSetting('app_settings', { key: KEY, value: text })
    if (!result.success)
      throw new Error(`Saving the message failed: ${result.error}`)
  }
  return getMessageTemplate()
}
