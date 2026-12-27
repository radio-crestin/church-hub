import { invoke } from '@tauri-apps/api/core'
import type { Window } from '@tauri-apps/api/window'

import { getCurrentPlatform } from '~/features/presentation/utils/platform'

/**
 * Puts one of the desktop app's windows in front, restored if it was
 * minimised. On Linux through the shell: Tauri's own calls leave a minimised
 * window where it is there (bring_forward.rs).
 */
export async function bringWindowForward(
  appWindow: Pick<Window, 'label' | 'unminimize' | 'show' | 'setFocus'>,
): Promise<void> {
  if (getCurrentPlatform() === 'linux') {
    return invoke('bring_window_forward', { label: appWindow.label })
  }
  await appWindow.unminimize()
  await appWindow.show()
  await appWindow.setFocus()
}
