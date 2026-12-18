import { getDatabase } from '../../../../db'
import { mixingPlaybookRuns } from '../../../../db/schema/mixing-playbooks'
import { emitMixingEvent } from '../../mixingEvents'
import type { RunProgress } from '../types'

/** Saves where a caller is in a playbook (one row per caller). */
export function upsertPlaybookRun(run: RunProgress): void {
  const values = {
    agent: run.agent,
    playbookId: run.playbookId,
    playbookTitle: run.playbookTitle,
    step: run.step,
    totalSteps: run.totalSteps,
    stepTitle: run.stepTitle,
    status: run.status,
    note: run.note ?? null,
    updatedAt: new Date(run.updatedAt),
    sessionId: run.sessionId,
  }
  getDatabase()
    .insert(mixingPlaybookRuns)
    .values({ key: run.key, ...values })
    .onConflictDoUpdate({ target: mixingPlaybookRuns.key, set: values })
    .run()
  emitMixingEvent({ type: 'playbooks' })
}
