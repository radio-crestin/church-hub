import type { WebPageInput, WebPageKey } from '../types'

const KEYS: ReadonlySet<string> = new Set<WebPageKey>([
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
])

/**
 * What a key does on the page, or null for one that is not the page's: text
 * comes as text, and Escape, the function keys and the app's own shortcuts
 * stay the app's.
 */
export function keyInput(event: {
  key: string
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}): WebPageInput | null {
  const command = event.ctrlKey || event.metaKey
  if (command && !event.altKey && event.key.toLowerCase() === 'a') {
    return { kind: 'key', key: 'SelectAll', shift: false, command: false }
  }
  if (!KEYS.has(event.key) || event.altKey) return null
  return {
    kind: 'key',
    key: event.key as WebPageKey,
    shift: event.shiftKey,
    command,
  }
}
