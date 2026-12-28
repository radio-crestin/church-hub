import { MESSAGE_TEMPLATE_SETTING } from './messageTemplateSetting'
import { deleteSetting, getSetting, upsertSetting } from '../../settings'

/** What a church that wrote no message of its own shares. */
export const DEFAULT_MESSAGE_TEMPLATE = '{day} {date}\n{link}'
export const MESSAGE_TEMPLATE_MAX = 2000

export function getMessageTemplate(): string {
  return (
    getSetting('app_settings', MESSAGE_TEMPLATE_SETTING)?.value ??
    DEFAULT_MESSAGE_TEMPLATE
  )
}

/** Saves the church's message; an empty one goes back to the default. */
export function saveMessageTemplate(template: string): string {
  const text = template.trim()
  if (!text || text === DEFAULT_MESSAGE_TEMPLATE) {
    deleteSetting('app_settings', MESSAGE_TEMPLATE_SETTING)
  } else {
    const result = upsertSetting('app_settings', {
      key: MESSAGE_TEMPLATE_SETTING,
      value: text,
    })
    if (!result.success)
      throw new Error(`Saving the message failed: ${result.error}`)
  }
  return getMessageTemplate()
}
