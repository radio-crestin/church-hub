import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { appendFile } from 'node:fs/promises'
import { join } from 'node:path'

import { shouldLog } from './logger'
import { maskSignIns } from './maskSignIns'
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
/** The last write handed to the disk: the next one comes after it. */
let writing: Promise<void> = Promise.resolve()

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
  const line = `[${timestamp}] [${level.toUpperCase()}] [${category}] ${message}${dataStr}\n`
  return maskSignIns(line)
}

/** The lines waiting for the log file: whoever takes them writes them. */
function takeWaiting(): string {
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = null
  const text = pendingText
  pendingText = ''
  return text
}

/**
 * Writes the waiting lines off the server's thread: on a busy disk one write
 * takes 0.1 s, and held the next slide for as long.
 */
function writeWaiting(): void {
  const path = pendingPath
  const text = takeWaiting()
  // Silently fail if we can't write to log file
  writing = writing.then(() => appendFile(path, text)).catch(() => {})
}

/** Writes the waiting lines at once: an error, or the last ones. */
function flushLogs(): void {
  const text = takeWaiting()
  if (!text) return
  try {
    appendFileSync(pendingPath, text)
  } catch {
    // Silently fail if we can't write to log file
  }
}

/** Once every line so far is in the log file (GET /api/logs reads it). */
export async function logsWritten(): Promise<void> {
  flushLogs()
  await writing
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
  if (level === 'error') flushLogs()
  else if (pendingText.length >= FLUSH_BYTES) writeWaiting()
  else if (!flushTimer) {
    flushTimer = setTimeout(writeWaiting, FLUSH_MS)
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
