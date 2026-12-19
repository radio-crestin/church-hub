import { stepState } from './stepState'
import type { PlaybookStatus } from './types'
import { readPlaybookCheck } from '../checks/readPlaybookChecks'
import { getPlaybook } from '../getPlaybook'
import { markDay } from '../marks/markDay'
import { readPlaybookMarks } from '../marks/readPlaybookMarks'
import { readPlaybookRuns } from '../runs/readPlaybookRuns'

const GOING = new Set(['running', 'waiting-for-user'])

/** One playbook's steps as they stand now: checks read, its day's marks, its run. */
export function readPlaybookStatus(id: string): PlaybookStatus {
  const { playbook } = getPlaybook(id)
  const day = markDay(playbook.cadence)
  const marks = readPlaybookMarks(day).filter((mark) => mark.playbookId === id)
  const steps = playbook.steps.map((step) => {
    const check = step.check ? readPlaybookCheck(step.check) : null
    const mark = marks.find((candidate) => candidate.step === step.number)
    return {
      number: step.number,
      title: step.title,
      state: stepState(check, mark),
      mixer: step.mixer ?? null,
      check,
      mark: mark
        ? { byAgent: mark.byAgent, at: mark.markedAt, note: mark.note }
        : null,
    }
  })
  return {
    id,
    title: playbook.title,
    cadence: playbook.cadence ?? 'day',
    day,
    steps,
    doneCount: steps.filter(
      (step) => step.state !== 'todo' && step.state !== 'recheck',
    ).length,
    run:
      readPlaybookRuns().find(
        (run) => run.playbookId === id && GOING.has(run.status),
      ) ?? null,
  }
}
