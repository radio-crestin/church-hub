import { taskFirstPort } from './task-port-block'

/** Where the suite's servers start outside a task. */
const DEFAULT_TEST_PORT = 3099

/**
 * The first port of the suite's servers: TEST_PORT, else the Superfactory
 * task's own port block (SUPERFACTORY_TASK, task-port-block.ts), else 3099.
 */
export function testPort(): number {
  if (process.env.TEST_PORT) return Number(process.env.TEST_PORT)
  const taskNumber = Number(process.env.SUPERFACTORY_TASK?.match(/\d+/)?.[0])
  return taskNumber ? taskFirstPort(taskNumber) : DEFAULT_TEST_PORT
}
