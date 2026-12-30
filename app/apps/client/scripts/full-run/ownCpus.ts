import { readFileSync } from 'node:fs'

/**
 * The CPUs this process may run on, by number: the test queue pins a run to
 * those it gave it, on Linux. Undefined elsewhere, where a run may use all.
 */
export function ownCpus(): number[] | undefined {
  if (process.platform !== 'linux') return undefined
  const list = readFileSync('/proc/self/status', 'utf8').match(
    /^Cpus_allowed_list:\s*(\S+)$/m,
  )?.[1]
  return list?.split(',').flatMap((range) => {
    const [first, last = first] = range.split('-').map(Number) as [
      number,
      number?,
    ]
    return Array.from({ length: last - first + 1 }, (_, i) => first + i)
  })
}
