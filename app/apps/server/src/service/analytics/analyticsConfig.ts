import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import type { AnalyticsConfig, UsageDataAnswer } from './types'
import { createLogger } from '../../utils/logger'
import { getDatabasePath } from '../../utils/paths'

const logger = createLogger('analytics')

/*
 * The usage-data choices (AnalyticsConfig), kept in a small file next to the
 * database rather than in it: PostHog is used from the very first line of
 * the server (boot heartbeat, boot failures), before the database is open,
 * and the desktop shell reads it too (app/tauri/src/posthog/consent.rs).
 * The browser build swaps this file (worker/shims/analyticsConfig.ts): a
 * browser has no file to keep it in.
 */

let cached: AnalyticsConfig | null = null

function configPath(): string {
  return join(dirname(getDatabasePath()), 'analytics.json')
}

/**
 * Written whole, then renamed over the old file (which replaces it on
 * Windows too): the shell, reading before every event, and the next boot
 * never see half a file, even after a crash mid-write.
 */
function save(config: AnalyticsConfig): void {
  const path = configPath()
  const draft = `${path}.${process.pid}.tmp`
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(draft, JSON.stringify(config, null, 2))
  renameSync(draft, path)
}

const isAnswer = (value: unknown): value is UsageDataAnswer =>
  value === 'accepted' || value === 'declined'

/** The computer's answer as saved, with its device id only while it is yes. */
function computerChoice(saved: Partial<AnalyticsConfig>) {
  if (!isAnswer(saved.computerAnswer)) return {}
  const { computerAnswer, computerDeviceId } = saved
  return computerAnswer === 'accepted' &&
    typeof computerDeviceId === 'string' &&
    computerDeviceId
    ? { computerAnswer, computerDeviceId }
    : { computerAnswer }
}

/** The saved choices; `unreadable` for a file that isn't JSON (a disk fault). */
function readSaved(path: string): Partial<AnalyticsConfig> | 'unreadable' {
  if (!existsSync(path)) return {}
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Partial<AnalyticsConfig>
  } catch (error) {
    logger.warning(
      `${path} is unreadable (${error}): no answer recorded and the switch off until an admin turns it on`,
    )
    return 'unreadable'
  }
}

function load(): AnalyticsConfig {
  const saved = readSaved(configPath())
  if (
    saved !== 'unreadable' &&
    typeof saved.installId === 'string' &&
    saved.installId
  ) {
    return {
      enabled: saved.enabled !== false,
      installId: saved.installId,
      ...computerChoice(saved),
    }
  }
  // The switch is on by default, but nothing is sent before a device's own
  // user accepts; the id is random, tied to nothing. Off after an unreadable
  // file: it may have held an admin's "off", which must not turn into "on".
  const fresh = { enabled: saved !== 'unreadable', installId: randomUUID() }
  save(fresh)
  return fresh
}

/** A church computer answers for itself here (its windows reach this server from the same machine); not in the browser server. */
export const CHURCH_COMPUTER_ANSWERS = true

export function getAnalyticsConfig(): AnalyticsConfig {
  cached ??= load()
  return cached
}

export function upsertAnalyticsEnabled(enabled: boolean): AnalyticsConfig {
  cached = { ...getAnalyticsConfig(), enabled }
  save(cached)
  return cached
}

/**
 * The church computer's own answer, given in its main window. A yes makes
 * its random device id (kept while it stays yes); a no deletes it at once,
 * so a later yes makes a new one.
 */
export function upsertComputerAnswer(answer: UsageDataAnswer): AnalyticsConfig {
  const { computerDeviceId, ...config } = getAnalyticsConfig()
  cached =
    answer === 'accepted'
      ? {
          ...config,
          computerAnswer: answer,
          computerDeviceId: computerDeviceId ?? randomUUID(),
        }
      : { ...config, computerAnswer: answer }
  save(cached)
  return cached
}
