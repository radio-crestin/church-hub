import type { Email } from '../accounts/email/sendEmail'
import type { StorageRequest } from './types'

/** Plain text in an HTML email: a church's words are never markup. */
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

/** Tells the admin (ADMIN_ALERT_EMAIL) a church asked for storage, in English then Romanian. */
export function storageRequestEmail(to: string, church: string, request: StorageRequest): Email {
  const lines = [
    `${church} asks for storage for its livestream videos.`,
    `${church} cere spațiu de stocare pentru videourile transmisiunilor.`,
    `Contact: ${request.contact}`,
    ...(request.requestedBy ? [`${request.requestedBy}`] : []),
    ...(request.note ? [request.note] : []),
  ]
  return {
    to,
    subject: `Church Hub: ${church.replace(/[\r\n]+/g, ' ')} asks for video storage`,
    text: lines.join('\n\n'),
    html: `<!doctype html><html><body style="font:14px/20px system-ui,sans-serif;color:#222">${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}</body></html>`,
  }
}
