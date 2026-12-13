// Church Hub's stand-in for osc-mcp's src/logger.ts: the app injects its own logger.
type LogData = Record<string, unknown>

export interface MixerOscLogger {
  info(msg: string, data?: LogData): void
  warn(msg: string, data?: LogData): void
  error(msg: string, data?: LogData): void
  debug(msg: string, data?: LogData): void
}

const silent: MixerOscLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
}

let current: MixerOscLogger = silent

/** Where the console core logs; silent until the app sets one. */
export function setMixerOscLogger(next: MixerOscLogger): void {
  current = next
}

export const logger: MixerOscLogger = {
  info: (msg, data) => current.info(msg, data),
  warn: (msg, data) => current.warn(msg, data),
  error: (msg, data) => current.error(msg, data),
  debug: (msg, data) => current.debug(msg, data),
}
