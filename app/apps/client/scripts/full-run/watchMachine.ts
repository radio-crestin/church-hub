import { cpus } from 'node:os'

import { diskStall } from './diskStall'
import { freeMemoryGb } from './freeMemoryGb'
import type { MachineRoom } from './nextLaneCount'
import { ownCpus } from './ownCpus'

const cpuTimes = () =>
  cpus().map(({ times }) => ({
    idle: times.idle,
    all: times.user + times.nice + times.sys + times.idle + times.irq,
  }))

type CpuTimes = ReturnType<typeof cpuTimes>

/** How many of the CPUs `ids` nobody used between two readings. */
function idleCpus(ids: number[], before: CpuTimes, after: CpuTimes): number {
  const passed = (key: 'idle' | 'all') =>
    ids.reduce(
      (sum, id) => sum + (after[id]?.[key] ?? 0) - (before[id]?.[key] ?? 0),
      0,
    )
  const all = passed('all')
  return all > 0 ? (passed('idle') / all) * ids.length : 0
}

/**
 * Measures the machine between one call and the next: the CPUs nobody used
 * meanwhile, over all and among the run's own (on every OS; Windows has no
 * load average, and Linux's mixes in what waits for the disk), its free
 * memory and the wait for its disk.
 */
export function watchMachine(): () => MachineRoom {
  let last = cpuTimes()
  const every = [...last.keys()]
  const own = ownCpus() ?? every
  return () => {
    const before = last
    last = cpuTimes()
    return {
      cpus: every.length,
      idleCpus: idleCpus(every, before, last),
      ownCpus: own.length,
      ownIdleCpus: idleCpus(own, before, last),
      freeGb: freeMemoryGb(),
      diskStall: diskStall(),
    }
  }
}
