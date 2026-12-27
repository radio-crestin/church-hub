import { automationsRequest } from './automationsRequest'
import type { RunsPage } from '../types'

/** A page of what the automations did, the newest first. */
export const fetchRuns = (before: number | null) =>
  automationsRequest<RunsPage>(
    `/runs${before === null ? '' : `?before=${before}`}`,
  )
