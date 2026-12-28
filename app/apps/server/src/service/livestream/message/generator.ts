import { dayWords } from './dayWords'
import { getMessageTemplate } from './messageTemplate'

/**
 * The text that shares a livestream, from the church's template. Without a
 * link yet, its place is left out; a template that forgot the link gets it on
 * a line of its own.
 */
export function generateBroadcastMessage(link = '', now = new Date()): string {
  const template = getMessageTemplate()
  const values = {
    day: dayWords(now),
    date: now.toLocaleDateString('ro-RO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
    link,
  }
  const text = template.replace(
    /\{(day|date|link)\}/g,
    (_, name: keyof typeof values) => values[name],
  )
  return (
    template.includes('{link}') ? text : `${text.trimEnd()}\n${link}`
  ).trim()
}
