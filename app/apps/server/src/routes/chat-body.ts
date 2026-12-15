import { CHAT_MESSAGE_MAX_LENGTH, CHAT_NAME_MAX_LENGTH } from '../service/chat'

/** The trimmed text of a JSON body's field, or why it can't be used. */
function readField(
  body: unknown,
  field: string,
  maxLength: number,
): { value: string } | { error: string } {
  const raw = (body as Record<string, unknown> | null)?.[field]
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value) return { error: `${field} is required` }
  if (value.length > maxLength) {
    return { error: `${field} is longer than ${maxLength} characters` }
  }
  return { value }
}

/** A message's text: 1 to 500 characters. */
export const readChatText = (body: unknown) =>
  readField(body, 'text', CHAT_MESSAGE_MAX_LENGTH)

/** A room's or a guest's name: 1 to 40 characters. */
export const readChatName = (body: unknown) =>
  readField(body, 'name', CHAT_NAME_MAX_LENGTH)

const AFTER_ID = /^\d{1,15}$/

/** The `after` query parameter (0 when left out), or null when it isn't an id. */
export function readAfterId(url: URL): number | null {
  const after = url.searchParams.get('after') ?? '0'
  return AFTER_ID.test(after) ? Number(after) : null
}

/** A JSON body, or null when there is none or it isn't JSON. */
export const readJson = (req: Request): Promise<unknown> =>
  req.json().catch(() => null)
