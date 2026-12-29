/**
 * The first port of a full run's lanes (scripts/full-run/), and of a task's own
 * run past the two its block holds: TEST_PORT, else a
 * range of its own below the tasks' blocks (task-port-block.ts), a hundred
 * ports per task. A test server frees its ports as it starts, so on the
 * blocks after its own a full run and another task's would stop each other.
 */
export function fullRunPort(): number {
  if (process.env.TEST_PORT) return Number(process.env.TEST_PORT)
  const task = Number(process.env.SUPERFACTORY_TASK?.match(/\d+/)?.[0] ?? 0)
  return 10_000 + (task % 90) * 100
}
