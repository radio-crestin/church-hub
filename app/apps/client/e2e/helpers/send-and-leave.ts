import { connect } from 'node:net'

/**
 * Sends a request and hangs up at once, as a page closed or reloaded right
 * after a click does: whoever sent it never sees the answer.
 */
export function sendAndLeave(
  baseURL: string,
  method: string,
  path: string,
  headers: Record<string, string>,
): Promise<void> {
  const { hostname, port, host } = new URL(baseURL)
  const lines = Object.entries({ Host: host, ...headers }).map(
    ([name, value]) => `${name}: ${value}`,
  )
  return new Promise((resolve, reject) => {
    const socket = connect(Number(port), hostname, () => {
      socket.write(
        `${method} ${path} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`,
        () => socket.destroy(),
      )
    })
    socket.on('close', () => resolve())
    socket.on('error', reject)
  })
}
