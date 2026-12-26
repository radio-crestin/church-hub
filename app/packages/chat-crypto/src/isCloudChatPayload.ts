import type { CloudChatPayload } from './types'

/** The longest message text, as the PC takes it (CHAT_MESSAGE_MAX_LENGTH). */
const MAX_TEXT = 500
/** The longest sender or room name a payload may carry. */
const MAX_NAME = 200
/** A cloud user id, as the backend makes them. */
const MAX_SENDER = 64
/** A device's id, as the app makes it. */
const MAX_DEVICE = 64

const isCount = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const isRoom = (value: unknown) => isCount(value) && (value as number) > 0
const isTime = (value: unknown) => isRoom(value)
const isText = (value: unknown, max: number) =>
  typeof value === 'string' && value.length <= max
const isOptional = (value: unknown, check: (value: unknown) => boolean) =>
  value === undefined || check(value)

/**
 * Whether a decrypted entry is a payload this version takes, each field of
 * its kind and within its bounds: whatever a key holder sealed, the PC
 * never stores, nor a phone shows, more than the app itself would send.
 */
export function isCloudChatPayload(value: unknown): value is CloudChatPayload {
  const entry = value as Partial<Record<string, unknown>> | null
  if (!entry || entry.v !== 1 || !isRoom(entry.room)) return false
  if (!isTime(entry.sentAt)) return false
  if (entry.kind === 'clear') return isCount(entry.before)
  return (
    entry.kind === 'message' &&
    isText(entry.text, MAX_TEXT) &&
    (entry.text as string).length > 0 &&
    isText(entry.name, MAX_NAME) &&
    isText(entry.roomName, MAX_NAME) &&
    isOptional(entry.guest, (guest) => typeof guest === 'boolean') &&
    isOptional(
      entry.sender,
      (sender) => sender === null || isText(sender, MAX_SENDER),
    ) &&
    isOptional(entry.device, (device) => isText(device, MAX_DEVICE))
  )
}
