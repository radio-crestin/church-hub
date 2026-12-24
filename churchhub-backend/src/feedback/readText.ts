import { SyncError } from '../sync/SyncError'

/** The trimmed text field ('' when absent); 400 when it is too long. */
export function readText(value: unknown, field: string, maxLength: number): string {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length > maxLength) {
    throw new SyncError(400, 'invalid_request', `${field} is longer than ${maxLength} characters`)
  }
  return text
}
