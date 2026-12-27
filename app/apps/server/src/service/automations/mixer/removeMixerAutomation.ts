import { mixerAutomationsChanged } from './mixerAutomationsChanged'
import { deleteMixerAutomation } from './store/deleteMixerAutomation'

/** Removes one; what it set now goes back, but for what a hand moved. False when there was none. */
export function removeMixerAutomation(id: number): boolean {
  const removed = deleteMixerAutomation(id)
  if (removed) mixerAutomationsChanged()
  return removed
}
