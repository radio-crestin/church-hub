import { setMixerOscLogger } from '@church-hub/mixer-osc'

import { log } from '../../utils/fileLogger'

const DEBUG =
  process.env.MIXING_DEBUG === 'true' || process.env.DEBUG === 'true'

/** Mixing's log: info and above always, debug with MIXING_DEBUG=true or DEBUG=true. */
export const mixingLogger = {
  debug: (message: string, data?: unknown) => {
    if (DEBUG) log('mixing', 'debug', message, data)
  },
  info: (message: string, data?: unknown) =>
    log('mixing', 'info', message, data),
  warn: (message: string, data?: unknown) =>
    log('mixing', 'warn', message, data),
  error: (message: string, data?: unknown) =>
    log('mixing', 'error', message, data),
}

setMixerOscLogger(mixingLogger)
