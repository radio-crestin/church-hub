import type { PublishResult } from './publishShare'
import { createJobRunner } from '../../../utils/createJobRunner'

/** The shares being published right now, one publish per share. */
export const shareJobs = createJobRunner<number, PublishResult>()
