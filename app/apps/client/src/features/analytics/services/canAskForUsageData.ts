import { getCurrentWindow } from '@tauri-apps/api/window'

import { isPostHogDisabledRoute } from '~/posthog'
import { answersAsComputer } from './deviceAnswer'

/**
 * Whether this window asks its user to share usage data: never a projection
 * screen or the demo, and on the church computer only the main window (the
 * projector and pop-out windows follow its answer).
 */
export function canAskForUsageData(): boolean {
  if (isPostHogDisabledRoute()) return false
  return !answersAsComputer() || getCurrentWindow().label === 'main'
}
