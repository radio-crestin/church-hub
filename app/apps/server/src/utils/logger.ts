import { maskSignIns } from './maskSignIns'

// A page that runs a server module (the web app's live mesh) has no `process`.
const env: Record<string, string | undefined> =
  typeof process === 'undefined' ? {} : process.env
const DEBUG = env.DEBUG === 'true'
const VERBOSE = env.VERBOSE === 'true'

export type LogLevel =
  | 'debug'
  | 'verbose'
  | 'trace'
  | 'info'
  | 'warning'
  | 'error'

/** Debug lines only with DEBUG=true, verbose and trace also with VERBOSE=true. */
export function shouldLog(level: LogLevel): boolean {
  switch (level) {
    case 'debug':
      return DEBUG
    case 'verbose':
    case 'trace':
      return VERBOSE || DEBUG
    case 'info':
    case 'warning':
    case 'error':
      return true
    default:
      return true
  }
}

function formatMessage(
  namespace: string,
  level: LogLevel,
  message: string,
): string {
  return `[${namespace}:${level}] ${maskSignIns(message)}`
}

type LogSink = (
  namespace: string,
  level: 'warning' | 'error',
  message: string,
) => void
let logSink: LogSink | null = null

/**
 * Where warnings and errors go besides the console: the server's log file,
 * set at its start (the console reaches only the desktop shell's own log,
 * and nothing in a browser), so a bug report holds every module's.
 */
export function setLogSink(sink: LogSink | null): void {
  logSink = sink
}

export function createLogger(namespace: string) {
  return {
    debug: (message: string) => {
      if (shouldLog('debug')) {
        // biome-ignore lint/suspicious/noConsole: Debug logging is intentional
        console.log(formatMessage(namespace, 'debug', message))
      }
    },
    verbose: (message: string) => {
      if (shouldLog('verbose')) {
        // biome-ignore lint/suspicious/noConsole: Verbose logging is intentional
        console.log(formatMessage(namespace, 'verbose', message))
      }
    },
    trace: (message: string) => {
      if (shouldLog('trace')) {
        // biome-ignore lint/suspicious/noConsole: Trace logging is intentional
        console.log(formatMessage(namespace, 'trace', message))
      }
    },
    info: (message: string) => {
      if (shouldLog('info')) {
        // biome-ignore lint/suspicious/noConsole: Info logging is intentional
        console.info(formatMessage(namespace, 'info', message))
      }
    },
    warning: (message: string) => {
      if (shouldLog('warning')) {
        // biome-ignore lint/suspicious/noConsole: Warning logging is intentional
        console.warn(formatMessage(namespace, 'warning', message))
        logSink?.(namespace, 'warning', message)
      }
    },
    error: (message: string) => {
      if (shouldLog('error')) {
        // biome-ignore lint/suspicious/noConsole: Error logging is intentional
        console.error(formatMessage(namespace, 'error', message))
        logSink?.(namespace, 'error', message)
      }
    },
  }
}
