/** What a machine has to spare right now. */
export interface MachineRoom {
  cpus: number
  idleCpus: number
  freeGb: number
}

/** Opening a lane takes this many idle CPUs: its own three and some for others. */
const IDLE_CPUS_TO_GROW = 5
const FREE_GB_TO_GROW = 8
/** Under this share of idle CPUs, others are waiting for one. */
const BUSY_IDLE_SHARE = 0.08
const LOW_GB = 4

/**
 * How many lanes a full run may keep open from now on: one more while the
 * machine has room, one fewer once it is short of it, always between `floor`
 * (the run's own share) and `most`.
 */
export function nextLaneCount(
  lanes: number,
  { cpus, idleCpus, freeGb }: MachineRoom,
  { floor, most }: { floor: number; most: number },
): number {
  if (idleCpus < cpus * BUSY_IDLE_SHARE || freeGb < LOW_GB)
    return Math.max(floor, lanes - 1)
  if (idleCpus >= IDLE_CPUS_TO_GROW && freeGb >= FREE_GB_TO_GROW)
    return Math.min(most, lanes + 1)
  return lanes
}
