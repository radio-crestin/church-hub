import { createLogger } from './logger'

const logger = createLogger('stalls')

/** How long nothing else may run before it is worth a line in the log. */
const STALL_MS = 100
const CHECK_EVERY_MS = 50

const underWay = new Map<symbol, string>()

/** Names what runs now, in the line about a stall; call the result when it ends. */
export function nameWork(name: string): () => void {
  const id = Symbol(name)
  underWay.set(id, name)
  return () => {
    underWay.delete(id)
  }
}

/**
 * Notes each time the server's only thread was held for STALL_MS or more,
 * with the requests under way: slides waited that long too. Little of it at
 * work: it waited for a disk or a processor. Most of it: that work belongs in
 * a process of its own (service/heavy-work).
 */
export function watchStalls(): void {
  let last = performance.now()
  let before = ''
  let cpu = process.cpuUsage()
  setInterval(() => {
    const now = performance.now()
    const held = now - last - CHECK_EVERY_MS
    last = now
    const names = [...new Set(underWay.values())].join(', ')
    const { user, system } = process.cpuUsage(cpu)
    cpu = process.cpuUsage()
    if (held >= STALL_MS) {
      logger.warning(
        `The server was held for ${held.toFixed(0)}ms, at work ${((user + system) / 1000).toFixed(0)}ms (${[before, names].filter(Boolean).join(', ') || 'no request'})`,
      )
    }
    before = names
  }, CHECK_EVERY_MS).unref()
}
