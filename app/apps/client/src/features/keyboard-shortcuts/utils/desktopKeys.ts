/**
 * Keys that work from any program, on Linux. Its newer desktops (Wayland) let
 * no app listen for them: the shell asks the desktop, which shows them to the
 * user once, and sends each press back (linux_desktop/system_keys in the
 * shell). A module-level store, as the Settings page tells which keys the
 * desktop refused.
 */

import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { ShortcutHandler } from '@tauri-apps/plugin-global-shortcut'
import { useSyncExternalStore } from 'react'

import { getCurrentPlatform } from '~/features/presentation/utils/platform'
import { trackedShortcutHandler } from './trackedShortcutHandler'

export interface DesktopKey {
  shortcut: string
  /** What the desktop's window says the key does. */
  description: string
  handler: ShortcutHandler
}

const PRESSED = 'system-key'

let handlers = new Map<string, ShortcutHandler>()
let listening: Promise<unknown> | null = null
let refused: string[] = []
const subscribers = new Set<() => void>()

/** Whether the desktop has a say in the keys that work from any program. */
export const desktopHoldsKeys = getCurrentPlatform() === 'linux'

/**
 * Holds exactly `keys` through the desktop and returns the ones left for the
 * app to hold itself: all of them where nobody has to be asked (X11), else
 * those the desktop refused, which then work only inside Church Hub.
 */
export async function holdDesktopKeys(
  keys: DesktopKey[],
): Promise<DesktopKey[]> {
  handlers = new Map(
    keys.map(({ shortcut, handler }) => [
      shortcut,
      trackedShortcutHandler(shortcut, handler),
    ]),
  )
  listening ??= listen<string>(PRESSED, ({ payload: shortcut }) =>
    handlers.get(shortcut)?.({ shortcut, id: 0, state: 'Pressed' }),
  )
  await listening
  const granted = await invoke<string[] | null>('hold_system_keys', {
    keys: keys.map(({ shortcut, description }) => ({ shortcut, description })),
  })
  const left = keys.filter(({ shortcut }) => !granted?.includes(shortcut))
  setRefused(granted ? left.map(({ shortcut }) => shortcut) : [])
  return left
}

/** Lets every key go, so that a press reaches the page (a new shortcut). */
export async function releaseDesktopKeys(): Promise<void> {
  handlers.clear()
  await invoke('hold_system_keys', { keys: [] })
}

function setRefused(shortcuts: string[]): void {
  if (refused.join() === shortcuts.join()) return
  refused = shortcuts
  for (const notify of subscribers) notify()
}

/** The keys set to work in any app that this desktop keeps to Church Hub. */
export function useRefusedDesktopKeys(): string[] {
  return useSyncExternalStore(
    (notify) => {
      subscribers.add(notify)
      return () => subscribers.delete(notify)
    },
    () => refused,
  )
}
