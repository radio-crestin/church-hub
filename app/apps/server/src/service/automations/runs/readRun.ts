import { type RunRow, toRun } from './toRun'
import { getRawDatabase } from '../../../db'
import type { AutomationRun } from '../types'

export function readRun(id: number): AutomationRun | null {
  const row = getRawDatabase()
    .query<RunRow, [number]>('SELECT * FROM automation_runs WHERE id = ?')
    .get(id)
  return row ? toRun(row) : null
}
