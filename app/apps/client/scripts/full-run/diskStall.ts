import { existsSync, readFileSync } from 'node:fs'

const PRESSURE_FILE = '/proc/pressure/io'

/**
 * The share of the last minute in which every process with work to do waited
 * for the disk (Linux's pressure stall information). 0 on the other systems
 * and on a kernel without it, which don't measure this.
 */
export function diskStall(): number {
  if (!existsSync(PRESSURE_FILE)) return 0
  const full = readFileSync(PRESSURE_FILE, 'utf8').match(
    /^full .*avg60=([\d.]+)/m,
  )?.[1]
  return Number(full ?? 0) / 100
}
