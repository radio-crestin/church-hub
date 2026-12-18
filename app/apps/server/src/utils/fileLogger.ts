import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { shouldLog } from './logger'
import { getLogsDir } from './paths'
import { pruneOldLogs } from './pruneOldLogs'

type Level = 'debug' | 'info' | 'warn' | 'error'

const LOG_DIR = getLogsDir()

// Lines are written together, at most this long after the first one, or
// when this much is waiting; an error line goes out at once.
const FLUSH_MS = 1000
const FLUSH_BYTES = 64 * 1024

let pendingPath = ''
let pendingText = ''
let flushTimer: ReturnType<typeof setTimeout> | null = null

// Ensure log directory exists (with error handling for read-only filesystems)
try {
  if (!existsSync(LOG_DIR)) {
    mkdirSync(LOG_DIR, { recursive: true })
  }
} catch {
  // Silently ignore if we can't create log directory (e.g., read-only filesystem)
}

if (typeof process !== 'undefined') process.on('exit', flushLogs)

function isLogged(level: Level): boolean {
  return shouldLog(level === 'warn' ? 'warning' : level)
}

function formatLogMessage(
  level: string,
  category: string,
  message: string,
  data?: unknown,
): string {
  const timestamp = new Date().toISOString()
  const dataStr = data ? ` ${JSON.stringify(data)}` : ''
  return `[${timestamp}] [${level.toUpperCase()}] [${category}] ${message}${dataStr}\n`
}

/** Writes the lines waiting for the log file (GET /api/logs reads them). */
export function flushLogs(): void {
  if (flushTimer) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  if (!pendingText) return
  const text = pendingText
  pendingText = ''
  try {
    appendFileSync(pendingPath, text)
  } catch {
    // Silently fail if we can't write to log file
  }
}

function writeLine(level: Level, line: string): void {
  const date = line.slice(1, 11)
  const path = join(LOG_DIR, `server-${date}.log`)
  if (path !== pendingPath) {
    // A new day (or the first line): the old days' logs go
    flushLogs()
    pendingPath = path
    pruneOldLogs(LOG_DIR)
  }
  pendingText += line
  if (level === 'error' || pendingText.length >= FLUSH_BYTES) {
    flushLogs()
  } else if (!flushTimer) {
    flushTimer = setTimeout(flushLogs, FLUSH_MS)
    flushTimer.unref?.()
  }
}

/**
 * Adds a line to the day's server log, from its level up (info by default,
 * debug with DEBUG=true; see shouldLog).
 */
export function logToFile(
  category: string,
  level: Level,
  message: string,
  data?: unknown,
): void {
  if (!isLogged(level)) return
  writeLine(level, formatLogMessage(level, category, message, data))
}

// Also log to console with the same format
export function log(
  category: string,
  level: Level,
  message: string,
  data?: unknown,
): void {
  if (!isLogged(level)) return
  const formatted = formatLogMessage(level, category, message, data)
  // biome-ignore lint/suspicious/noConsole: logging utility
  console.log(formatted.trim())
  writeLine(level, formatted)
}

// MIDI-specific logger
export const midiLogger = {
  debug: (message: string, data?: unknown) =>
    log('midi', 'debug', message, data),
  info: (message: string, data?: unknown) => log('midi', 'info', message, data),
  warn: (message: string, data?: unknown) => log('midi', 'warn', message, data),
  error: (message: string, data?: unknown) =>
    log('midi', 'error', message, data),
}

// WebSocket-specific logger
export const wsLogger = {
  debug: (message: string, data?: unknown) =>
    log('websocket', 'debug', message, data),
  info: (message: string, data?: unknown) =>
    log('websocket', 'info', message, data),
  warn: (message: string, data?: unknown) =>
    log('websocket', 'warn', message, data),
  error: (message: string, data?: unknown) =>
    log('websocket', 'error', message, data),
}

// Auth-specific logger (login / logout / account switch — who did what and
// when, plus failed attempts). Persisted to the daily log so the Logs viewer
// and bug reports show the authentication trail.
export const authLogger = {
  info: (message: string, data?: unknown) => log('auth', 'info', message, data),
  warn: (message: string, data?: unknown) => log('auth', 'warn', message, data),
  error: (message: string, data?: unknown) =>
    log('auth', 'error', message, data),
}
