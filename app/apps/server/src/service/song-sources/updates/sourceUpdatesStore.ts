import type { SourceUpdate } from './types'
import { getSetting, upsertSetting } from '../../settings'

const UPDATES_KEY = 'song_sources_updates'
const AUTO_UPDATE_KEY = 'song_sources_auto_update'
const OFF_KEY = 'song_sources_off'

/**
 * A check saved before new and similar songs were counted apart is checked
 * again in full: its checksum is dropped.
 */
function upgrade(update: SourceUpdate): SourceUpdate {
  if (update.similarCount !== undefined) return update
  return {
    ...update,
    checksum: '',
    newCount: 0,
    similarCount: 0,
    changedCount: 0,
    updated: 0,
  }
}

/** Each source's last check, kept across restarts (its checksum skips work). */
export function getStoredSourceUpdates(): SourceUpdate[] {
  const raw = getSetting('app_settings', UPDATES_KEY)?.value
  return raw ? (JSON.parse(raw) as SourceUpdate[]).map(upgrade) : []
}

export function saveSourceUpdates(updates: SourceUpdate[]): void {
  upsertSetting('app_settings', {
    key: UPDATES_KEY,
    value: JSON.stringify(updates),
  })
}

/** Sync without approval; on unless the user turned it off. */
export function getAutoUpdateSongs(): boolean {
  return getSetting('app_settings', AUTO_UPDATE_KEY)?.value !== 'false'
}

/**
 * The sources the church turned off: never checked nor synced on their own,
 * their songs still there in Song discovery. Every source is on until then,
 * one an update of the app brings too.
 */
export function getOffSourceIds(): string[] {
  const raw = getSetting('app_settings', OFF_KEY)?.value
  return raw ? (JSON.parse(raw) as string[]) : []
}

export function setSourceOff(sourceId: string, off: boolean): void {
  const others = getOffSourceIds().filter((id) => id !== sourceId)
  upsertSetting('app_settings', {
    key: OFF_KEY,
    value: JSON.stringify(off ? [...others, sourceId] : others),
  })
}

export function setAutoUpdateSongs(enabled: boolean): void {
  upsertSetting('app_settings', {
    key: AUTO_UPDATE_KEY,
    value: String(enabled),
  })
}
