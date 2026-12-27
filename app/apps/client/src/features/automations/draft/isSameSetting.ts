import type { AutomationWhat } from '../types'

/** Whether two automations are the same setting of Church Hub: saving one replaces the other. A mixer's stand side by side. */
export function isSameSetting(a: AutomationWhat, b: AutomationWhat): boolean {
  if (a.kind !== b.kind || a.kind === 'mixer') return false
  // One presentation at most starts with Church Hub.
  if (a.kind === 'presentationAppStart') return true
  if ('scheduleId' in a && 'scheduleId' in b) {
    return a.scheduleId === b.scheduleId
  }
  if (a.kind === 'contentScene' && b.kind === 'contentScene') {
    return a.content === b.content
  }
  return true
}
