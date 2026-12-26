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

/** A device's id for the chat: random, made on the device. */
const DEVICE = /^[\w-]{1,64}$/

/** The device a request names (null: none), or undefined when it isn't an id. */
export function readDevice(device: unknown): string | null | undefined {
  if (device === undefined || device === null) return null
  return typeof device === 'string' && DEVICE.test(device) ? device : undefined
}

const AFTER_ID = /^\d{1,15}$/

/** The `after` query parameter (0 when left out), or null when it isn't an id. */
export function readAfterId(url: URL): number | null {
  const after = url.searchParams.get('after') ?? '0'
  return AFTER_ID.test(after) ? Number(after) : null
}

const MARKS = /^(?:\d{1,15}:\d{1,15})(?:,\d{1,15}:\d{1,15}){0,199}$/

/**
 * The `read` query parameter: the last message read in each room on the
 * device (`<room>:<message>,…`, none when left out), or null when malformed.
 */
export function readMarks(url: URL): Map<number, number> | null {
  const read = url.searchParams.get('read') ?? ''
  if (!read) return new Map()
  if (!MARKS.test(read)) return null
  return new Map(
    read.split(',').map((pair) => {
      const [room, message] = pair.split(':')
      return [Number(room), Number(message)] as const
    }),
  )
}

/** A JSON body, or null when there is none or it isn't JSON. */
export const readJson = (req: Request): Promise<unknown> =>
  req.json().catch(() => null)
