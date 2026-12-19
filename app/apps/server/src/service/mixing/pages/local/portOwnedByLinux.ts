import { readdirSync, readlinkSync } from 'node:fs'

import { listeningInodesLinux } from './listeningInodesLinux'

/**
 * Whether the process holds a socket listening on the port: the listening
 * sockets' inodes (/proc/net/tcp{,6}) among its open files (/proc/<pid>/fd,
 * `socket:[<inode>]`). A process that is gone, or another user's, whose
 * files this one can't read, doesn't count.
 */
export function portOwnedByLinux(port: number, pid: number): boolean {
  const inodes = listeningInodesLinux(port)
  if (inodes.size === 0) return false
  let fds: string[]
  try {
    fds = readdirSync(`/proc/${pid}/fd`)
  } catch {
    return false
  }
  return fds.some((fd) => {
    try {
      const socket = /^socket:\[(\d+)\]$/.exec(
        readlinkSync(`/proc/${pid}/fd/${fd}`),
      )
      return !!socket?.[1] && inodes.has(socket[1])
    } catch {
      // Closed since the directory was read.
      return false
    }
  })
}
