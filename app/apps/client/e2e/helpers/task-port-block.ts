import { PORTS_PER_SERVER } from './server-ports'

/**
 * Each task owns a block of ports for its e2e run, one server per worker:
 * TASK_PORT_BASE + n × TASK_PORT_BLOCK onwards (n = the task's number). Blocks
 * never overlap, stay clear of 3000/3001 and the review ports (4100 + n), and
 * stay below the OS's ephemeral range (Linux starts at 32768) up to task ~1000.
 * Shared by the worktree scripts (app/scripts/worktree-common.ts) and the
 * suite's own config, which Playwright loads under Node.
 */
export const WORKTREE_E2E_WORKERS = 2
export const TASK_PORT_BLOCK = WORKTREE_E2E_WORKERS * PORTS_PER_SERVER
export const TASK_PORT_BASE = 20000

/** A task's first port (T-052 → 20624). */
export const taskFirstPort = (taskNumber: number) =>
  TASK_PORT_BASE + taskNumber * TASK_PORT_BLOCK
