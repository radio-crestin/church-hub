import type {
  AutomationRun,
  AutomationType,
  RunCause,
  RunResult,
} from '../types'

export interface RunRow {
  id: number
  type: AutomationType
  automations: string
  cause: string
  result: string
  change_group: string | null
  at: number
}

/** A history row as the app reads it. */
export const toRun = (row: RunRow): AutomationRun => ({
  id: row.id,
  type: row.type,
  automations: JSON.parse(row.automations) as string[],
  cause: JSON.parse(row.cause) as RunCause,
  result: JSON.parse(row.result) as RunResult,
  changeGroup: row.change_group,
  at: row.at,
})
