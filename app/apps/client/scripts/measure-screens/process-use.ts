/** CPU time and memory of processes, from Linux's /proc. */
import { readdirSync, readFileSync } from 'node:fs'

const TICKS_PER_SECOND = 100

function stat(pid: number): { parent: number; cpuSeconds: number } | null {
  try {
    const line = readFileSync(`/proc/${pid}/stat`, 'utf8')
    const fields = line.slice(line.lastIndexOf(')') + 2).split(' ')
    return {
      parent: Number(fields[1]),
      cpuSeconds: (Number(fields[11]) + Number(fields[12])) / TICKS_PER_SECOND,
    }
  } catch {
    return null // it ended meanwhile
  }
}

/** `pid` and every process under it. */
export function processTree(pid: number): number[] {
  const parents = new Map<number, number>()
  for (const name of readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue
    const found = stat(Number(name))
    if (found) parents.set(Number(name), found.parent)
  }
  const tree = [pid]
  for (let i = 0; i < tree.length; i++)
    for (const [child, parent] of parents)
      if (parent === tree[i]) tree.push(child)
  return tree
}

export const cpuSeconds = (pids: number[]) =>
  pids.reduce((sum, pid) => sum + (stat(pid)?.cpuSeconds ?? 0), 0)

/** Memory of these processes in MB, a page they share counted once (PSS). */
export function memoryMb(pids: number[]): number {
  let kb = 0
  for (const pid of pids) {
    try {
      const rollup = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8')
      kb += Number(/^Pss:\s+(\d+)/m.exec(rollup)?.[1] ?? 0)
    } catch {
      // it ended meanwhile
    }
  }
  return Math.round(kb / 1024)
}
