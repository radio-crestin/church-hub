import { CPUS_PER_WORKER } from '../../e2e/helpers/e2e-workers'

/** What a machine has to spare right now. */
export interface MachineRoom {
  cpus: number
  idleCpus: number
  /** The CPUs this run may use: its share of the queue's, else all of them. */
  ownCpus: number
  ownIdleCpus: number
  freeGb: number
}

/** How many lanes a run may have open. */
export interface LaneLimits {
  /** Kept however short the machine is. */
  least: number
  /** The run's own share: what it opens unless the machine is short. */
  share: number
  /** Past its share, while the machine is calm. */
  most: number
}

/** Opening a lane past the share takes this many idle CPUs: its own three and some for others. */
const IDLE_CPUS_TO_GROW = 5
const FREE_GB_TO_GROW = 8
/** Under this share of idle CPUs, others are waiting for one. */
const BUSY_IDLE_SHARE = 0.08
const LOW_GB = 4
/** Back towards the share: what a lane takes, over what is too little. */
const FREE_GB_TO_COME_BACK = 6

/**
 * Whether the machine is out of memory or of processor time. A run that fills
 * the CPUs it was given is only using them, and a machine busy elsewhere takes
 * nothing from it: both must be full.
 */
export function isShort(room: MachineRoom): boolean {
  return (
    room.freeGb < LOW_GB ||
    (room.idleCpus < room.cpus * BUSY_IDLE_SHARE &&
      room.ownIdleCpus < room.ownCpus * BUSY_IDLE_SHARE)
  )
}

/**
 * How many lanes a run may keep open from now on: one fewer while the machine
 * is short, down to `least`; back up to its share once that has passed; past
 * it, up to `most`, only while there is room for others too.
 */
export function nextLaneCount(
  lanes: number,
  room: MachineRoom,
  { least, share, most }: LaneLimits,
): number {
  if (isShort(room)) return Math.max(least, lanes - 1)
  const hasRoom =
    lanes < share
      ? room.ownIdleCpus >= CPUS_PER_WORKER &&
        room.freeGb >= FREE_GB_TO_COME_BACK
      : room.idleCpus >= IDLE_CPUS_TO_GROW && room.freeGb >= FREE_GB_TO_GROW
  return hasRoom ? Math.min(most, lanes + 1) : lanes
}
