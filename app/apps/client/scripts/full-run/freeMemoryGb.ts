import { execFileSync } from 'node:child_process'
import { freemem, totalmem } from 'node:os'

const GB = 1024 ** 3

/**
 * The memory a program could still get, in GB. macOS keeps nearly all of its
 * memory in use as caches, and `freemem` counts only the pages nobody uses:
 * there the kernel's own share of available memory is asked for.
 */
export function freeMemoryGb(): number {
  if (process.platform !== 'darwin') return freemem() / GB
  const percent = Number(
    execFileSync('sysctl', ['-n', 'kern.memorystatus_level'], {
      encoding: 'utf8',
      timeout: 5_000,
    }),
  )
  return (totalmem() * percent) / 100 / GB
}
