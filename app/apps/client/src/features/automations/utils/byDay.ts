import type { AutomationRun } from '../types'

/** Runs, the newest first, cut into the days they were on. */
export function byDay(runs: AutomationRun[]): AutomationRun[][] {
  const days: AutomationRun[][] = []
  let last = ''
  for (const run of runs) {
    const day = new Date(run.at).toDateString()
    if (day === last) days.at(-1)?.push(run)
    else days.push([run])
    last = day
  }
  return days
}
