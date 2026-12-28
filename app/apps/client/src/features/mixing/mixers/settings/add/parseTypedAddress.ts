/** "192.168.1.50" or "192.168.1.50:10023", as typed. */
export function parseTypedAddress(typed: string): {
  host: string
  port?: number
} {
  const [host = '', port] = typed.trim().split(':')
  return port ? { host, port: Number(port) } : { host }
}
