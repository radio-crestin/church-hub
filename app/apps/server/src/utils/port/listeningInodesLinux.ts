import { existsSync, readFileSync } from 'node:fs'

/** A socket's state in /proc/net/tcp: TCP_LISTEN. */
const LISTEN = '0A'

/**
 * The inodes of the TCP sockets listening on this port, IPv4 and IPv6, from
 * /proc/net/tcp{,6}: `sl local_address rem_address st … inode`, the local
 * address as `<hex ip>:<hex port>`.
 */
export function listeningInodesLinux(port: number): Set<string> {
  const inodes = new Set<string>()
  for (const table of ['/proc/net/tcp', '/proc/net/tcp6']) {
    // No IPv6 on this machine: no tcp6 table.
    if (!existsSync(table)) continue
    for (const line of readFileSync(table, 'utf8').split('\n').slice(1)) {
      const fields = line.trim().split(/\s+/)
      const localPort = fields[1]?.split(':')[1]
      if (
        fields[3] === LISTEN &&
        localPort &&
        Number.parseInt(localPort, 16) === port &&
        fields[9]
      ) {
        inodes.add(fields[9])
      }
    }
  }
  return inodes
}
