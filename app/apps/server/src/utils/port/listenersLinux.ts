import { readdirSync } from 'node:fs'

import { holdsSocketLinux } from './holdsSocketLinux'
import { listeningInodesLinux } from './listeningInodesLinux'

/** Linux: from /proc, as `lsof` isn't on every computer. */
export function listenersLinux(port: number): number[] {
  const inodes = listeningInodesLinux(port)
  if (inodes.size === 0) return []
  return readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .map(Number)
    .filter((pid) => holdsSocketLinux(pid, inodes))
}
