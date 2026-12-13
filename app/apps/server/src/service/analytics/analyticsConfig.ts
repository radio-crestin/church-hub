import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { AnalyticsConfig, UsageDataAnswer } from './types'
import { getDatabasePath } from '../../utils/paths'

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

function save(config: AnalyticsConfig): void {
  const path = configPath()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(config, null, 2))
}

const isAnswer = (value: unknown): value is UsageDataAnswer =>
  value === 'accepted' || value === 'declined'

/** The computer's answer as saved, with its device id once it has one. */
function computerChoice(saved: Partial<AnalyticsConfig>) {
  if (!isAnswer(saved.computerAnswer)) return {}
  const { computerAnswer, computerDeviceId } = saved
  return typeof computerDeviceId === 'string' && computerDeviceId
    ? { computerAnswer, computerDeviceId }
    : { computerAnswer }
}

function load(): AnalyticsConfig {
  const path = configPath()
  if (existsSync(path)) {
    const saved = JSON.parse(
      readFileSync(path, 'utf8'),
    ) as Partial<AnalyticsConfig>
    if (typeof saved.installId === 'string' && saved.installId) {
      return {
        enabled: saved.enabled !== false,
        installId: saved.installId,
        ...computerChoice(saved),
      }
    }
  }
  // The switch is on by default, but nothing is sent before a device's own
  // user accepts; the id is random, tied to nothing.
  const fresh = { enabled: true, installId: randomUUID() }
  save(fresh)
  return fresh
}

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
 * The church computer's own answer, given in its main window. Its random
 * device id is made the first time it accepts and kept after, so a yes
 * given again reports under the same id; nothing uses it while declined.
 */
export function upsertComputerAnswer(answer: UsageDataAnswer): AnalyticsConfig {
  const config = getAnalyticsConfig()
  const computerDeviceId =
    config.computerDeviceId ??
    (answer === 'accepted' ? randomUUID() : undefined)
  cached = computerDeviceId
    ? { ...config, computerAnswer: answer, computerDeviceId }
    : { ...config, computerAnswer: answer }
  save(cached)
  return cached
}
