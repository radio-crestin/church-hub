import { cpus, freemem } from 'node:os'

import type { MachineRoom } from './nextLaneCount'

const cpuTimes = () => {
  const times = cpus().map((cpu) => cpu.times)
  const idle = times.reduce((sum, time) => sum + time.idle, 0)
  const all = times.reduce(
    (sum, { user, nice, sys, idle, irq }) =>
      sum + user + nice + sys + idle + irq,
    0,
  )
  return { idle, all }
}

/**
 * Measures the machine between one call and the next: the CPUs nobody used
 * meanwhile (on every OS; Windows has no load average) and its free memory.
 */
export function watchMachine(): () => MachineRoom {
  let last = cpuTimes()
  return () => {
    const now = cpuTimes()
    const all = now.all - last.all
    const idleShare = all > 0 ? (now.idle - last.idle) / all : 0
    last = now
    const count = cpus().length
    return {
      cpus: count,
      idleCpus: idleShare * count,
      freeGb: freemem() / 1024 ** 3,
    }
  }
}
