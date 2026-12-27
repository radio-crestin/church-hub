import { upsertRun } from './upsertRun'
import { automationsChanged } from '../automationsChanged'
import { automationsLogger } from '../logger'
import type { AutomationRun } from '../types'

/**
 * Notes what automations did, for the page's history. A history that can't
 * be written never stops the automation that did its work.
 */
export function recordRun(
  run: Omit<AutomationRun, 'id' | 'at' | 'changeGroup'> & {
    changeGroup?: string
  },
): void {
  try {
    upsertRun({
      ...run,
      changeGroup: run.changeGroup ?? null,
      at: Date.now(),
    })
  } catch (error) {
    automationsLogger.error(`Recording a run failed: ${error}`)
    return
  }
  automationsChanged()
}
