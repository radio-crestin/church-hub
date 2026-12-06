import type { Database } from 'bun:sqlite'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[open-shipped-whatsapp-in-app:${level}] ${message}`)
}

const MIGRATION_KEY = 'open_shipped_whatsapp_in_app_v1'

/**
 * The WhatsApp page the default settings seeded into new installs from
 * January 2026 until T-114, set to always open in its own window. A page someone
 * adds opens inside the app, so only this seeded one is changed, and only
 * while its window settings are still the seeded ones.
 */
const SEEDED_WHATSAPP_ID = 'custom_1767730144882_yd2xnu2'

interface NativeWindowSettings {
  openInNativeWindow?: boolean
  autoOpenOnStartup?: boolean
  forceNativeWindow?: boolean
}

interface SidebarItem {
  id?: string
  settings?: { nativeWindow?: NativeWindowSettings }
}

function hasSeededWindowSettings(item: SidebarItem): boolean {
  const nativeWindow = item.settings?.nativeWindow
  return (
    item.id === SEEDED_WHATSAPP_ID &&
    nativeWindow?.openInNativeWindow === true &&
    nativeWindow.autoOpenOnStartup === false &&
    nativeWindow.forceNativeWindow === true
  )
}

/**
 * Opens the seeded WhatsApp page inside the app instead of in its own window.
 * Middle-click still opens it in a window. Runs once, so someone who turns
 * "always in a window" back on keeps it.
 */
export function openShippedWhatsAppInApp(db: Database): void {
  if (readSetting(db, MIGRATION_KEY) !== null) {
    log('debug', 'Already applied, skipping')
    return
  }

  const sidebarJson = readSetting(db, 'sidebar_configuration')
  const config = sidebarJson
    ? (JSON.parse(sidebarJson) as { items?: SidebarItem[] })
    : {}
  const seeded = config.items?.find(hasSeededWindowSettings)

  if (seeded?.settings?.nativeWindow) {
    seeded.settings.nativeWindow.forceNativeWindow = false
    db.run(
      'UPDATE app_settings SET value = ?, updated_at = unixepoch() WHERE key = ?',
      [JSON.stringify(config), 'sidebar_configuration'],
    )
    log('info', 'The seeded WhatsApp page now opens inside the app')
  }

  db.run(
    'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
    [MIGRATION_KEY, JSON.stringify({ changed: Boolean(seeded) })],
  )
}

function readSetting(db: Database, key: string): string | null {
  return (
    db
      .query<{ value: string }, [string]>(
        'SELECT value FROM app_settings WHERE key = ?',
      )
      .get(key)?.value ?? null
  )
}
