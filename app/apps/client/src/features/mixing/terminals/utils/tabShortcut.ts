import { isMac } from './isMac'

export type TabShortcut = 'previous' | 'next' | 'new'

/** The shortcuts as they are written on this keyboard. */
export const tabShortcutKeys = (): Record<TabShortcut, string> =>
  isMac()
    ? { previous: '⇧⌘[', next: '⇧⌘]', new: '⌘T' }
    : { previous: 'Ctrl+Shift+[', next: 'Ctrl+Shift+]', new: 'Ctrl+Shift+T' }

/**
 * The tab shortcut a key press is; null for any other key. Alt+← and Alt+→,
 * IntelliJ's own, go back and forward in the app (history-navigation).
 */
export function tabShortcut(event: KeyboardEvent): TabShortcut | null {
  const mac = isMac()
  const mod = mac
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey
  if (!mod || event.altKey) return null
  // Off a Mac, Ctrl+T without Shift is the shell's.
  if (event.code === 'KeyT') return event.shiftKey !== mac ? 'new' : null
  if (!event.shiftKey) return null
  if (event.code === 'BracketLeft') return 'previous'
  return event.code === 'BracketRight' ? 'next' : null
}
