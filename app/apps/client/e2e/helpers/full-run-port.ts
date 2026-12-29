const FIRST_PORT = 10_000
/** A task's range: up to 14 lanes. */
const PORTS_PER_TASK = 100
/** Tasks side by side, then as many ports left out: a spec's extra servers listen 600 ports past its lane's (extra-server.ts). */
const TASKS_PER_GROUP = 6
const PORTS_PER_GROUP = 2 * TASKS_PER_GROUP * PORTS_PER_TASK
const GROUPS = 8

/**
 * The first port of a full run's lanes (scripts/full-run/), and of a task's own
 * run past the two its block holds: TEST_PORT, else a range of its own below
 * the tasks' blocks (task-port-block.ts), the same again every 48 tasks. A test
 * server frees its ports as it starts, so on another run's ports the two would
 * stop each other.
 */
export function fullRunPort(): number {
  if (process.env.TEST_PORT) return Number(process.env.TEST_PORT)
  const task = Number(process.env.SUPERFACTORY_TASK?.match(/\d+/)?.[0] ?? 0)
  const place = task % (GROUPS * TASKS_PER_GROUP)
  return (
    FIRST_PORT +
    Math.floor(place / TASKS_PER_GROUP) * PORTS_PER_GROUP +
    (place % TASKS_PER_GROUP) * PORTS_PER_TASK
  )
}
