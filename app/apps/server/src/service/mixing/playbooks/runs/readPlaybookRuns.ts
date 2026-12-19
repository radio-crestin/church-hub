import { desc, gte } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingPlaybookRuns } from '../../../../db/schema/mixing-playbooks'
import { RUN_MAX_AGE_MS } from '../constants'
import type { RunProgress, RunStatus } from '../types'

/** Playbook runs reported in the last 12 hours, newest first. */
export function readPlaybookRuns(now = Date.now()): RunProgress[] {
  return getDatabase()
    .select()
    .from(mixingPlaybookRuns)
    .where(gte(mixingPlaybookRuns.updatedAt, new Date(now - RUN_MAX_AGE_MS)))
    .orderBy(desc(mixingPlaybookRuns.updatedAt))
    .all()
    .map((row) => ({
      key: row.key,
      agent: row.agent,
      playbookId: row.playbookId,
      playbookTitle: row.playbookTitle,
      step: row.step,
      totalSteps: row.totalSteps,
      stepTitle: row.stepTitle,
      status: row.status as RunStatus,
      ...(row.note && { note: row.note }),
      updatedAt: row.updatedAt.toISOString(),
      sessionId: row.sessionId,
    }))
}
