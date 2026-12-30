import { readdirSync, readlinkSync } from 'node:fs'

/** Whether one of the process's open files is one of these sockets (/proc/<pid>/fd, `socket:[<inode>]`). */
export function holdsSocketLinux(pid: number, inodes: Set<string>): boolean {
  let fds: string[]
  try {
    fds = readdirSync(`/proc/${pid}/fd`)
  } catch {
    // Gone, or another user's, whose files this one can't read.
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
