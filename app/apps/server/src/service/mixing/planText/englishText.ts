import type { PlanParam, PlanText } from './planText'
import en from '../../../../../client/src/i18n/locales/en/mixing.json'

type Messages = { [key: string]: string | Messages }

/** The English message at a dotted key under `plan.`; the key itself when missing. */
function message(key: string): string {
  let node: string | Messages = en.plan as Messages
  for (const part of key.split('.')) {
    if (typeof node === 'string') return key
    node = node[part] ?? key
  }
  return typeof node === 'string' ? node : key
}

function said(param: PlanParam): string {
  if (typeof param === 'string' || typeof param === 'number')
    return String(param)
  if (Array.isArray(param)) return param.map(said).join('; ')
  return message(param.key).replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = param.params?.[name]
    return value === undefined ? '' : said(value)
  })
}

/**
 * A PlanText in English, as a sentence, for an agent: the app says the same
 * text in the person's language (utils/planText on the client), from the
 * same messages.
 */
export function englishText(text: PlanText): string {
  const line = said(text)
  return line.charAt(0).toUpperCase() + line.slice(1)
}
