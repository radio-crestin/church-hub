import {
  register,
  type ShortcutHandler,
} from '@tauri-apps/plugin-global-shortcut'

import { trackedShortcutHandler } from './trackedShortcutHandler'

/** Registers a key held by the OS: it works from any program. */
export function registerTrackedShortcut(
  shortcut: string,
  handler: ShortcutHandler,
): Promise<void> {
  return register(shortcut, trackedShortcutHandler(shortcut, handler))
}
