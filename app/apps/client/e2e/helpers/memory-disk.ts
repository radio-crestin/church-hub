import { readFileSync, statfsSync } from 'node:fs'
import { freemem, totalmem } from 'node:os'

/** Linux's folder kept in memory: nothing written there reaches the disk. */
export const MEMORY_DISK = '/dev/shm'

const GB = 1024 ** 3
/** A spec's folder holds a few hundred MB: a quarter of the machine's memory stays free, at least 8 GB. */
const LEAST_FREE_MEMORY = 8 * GB
const FREE_ON_MEMORY_DISK = 4 * GB

interface Room {
  /** The machine's memory a program could still get, in bytes. */
  freeMemory: number
  /** All it has. */
  totalMemory: number
  /** The memory disk's size and what is free of it, in bytes; undefined without one that runs programs. */
  memoryDisk?: { size: number; free: number }
}

/**
 * Whether a spec's temp folder goes in memory: asked for each folder, since
 * others' work comes and goes. Each server a spec starts writes some 330 MB
 * that its spec deletes again: 30 GB in a full run, which kept a test
 * machine's disk busy (T-449). At least half of the memory disk stays free:
 * other programs share it.
 */
export function hasRoomInMemory(
  { freeMemory, totalMemory, memoryDisk }: Room = roomNow(),
): boolean {
  return (
    memoryDisk !== undefined &&
    freeMemory >= Math.max(LEAST_FREE_MEMORY, totalMemory / 4) &&
    memoryDisk.free >= Math.max(FREE_ON_MEMORY_DISK, memoryDisk.size / 2)
  )
}

function roomNow(): Room {
  return {
    freeMemory: freemem(),
    totalMemory: totalmem(),
    memoryDisk: memoryDiskRoom(),
  }
}

/** Specs put programs in their temp folders: a memory disk that refuses to run them (Docker's) won't do. */
function memoryDiskRoom(): Room['memoryDisk'] {
  if (process.platform !== 'linux') return undefined
  const options = readFileSync('/proc/mounts', 'utf8')
    .split('\n')
    .map((line) => line.split(' '))
    .find(([, folder, type]) => folder === MEMORY_DISK && type === 'tmpfs')?.[3]
    ?.split(',')
  if (!options?.includes('rw') || options.includes('noexec')) return undefined
  const { bsize, blocks, bavail } = statfsSync(MEMORY_DISK)
  return { size: blocks * bsize, free: bavail * bsize }
}
