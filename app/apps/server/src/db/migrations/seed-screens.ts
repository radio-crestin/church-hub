import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import {
  BUNDLED_KEY_FOR_SCREEN,
  BUNDLED_TEMPLATES,
} from '../../service/slide-templates/bundledTemplates'
import type { TemplateDesign } from '../../service/slide-templates/types'
import defaultScreens from '../fixtures/default-screens.json'
import type { ScreenFixture } from '../fixtures/screen-fixture'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: seed logging
  console.log(`[seed-screens:${level}] ${message}`)
}

/** The seed key of the Chords screen, offered once to installs that had screens. */
const CHORDS_SCREEN = 'screen:chords'

/** The bundled design a seeded screen starts from: the Chords one for chords. */
function bundledDesign(screen: ScreenFixture): TemplateDesign {
  const key = screen.showChords ? 'chords' : BUNDLED_KEY_FOR_SCREEN[screen.type]
  const bundled = BUNDLED_TEMPLATES.find((template) => template.key === key)
  if (!bundled) throw new Error(`No bundled template "${key}"`)
  return bundled.design()
}

/** The screen's own template, named after it: its design to change. */
function insertTemplate(db: Database, screen: ScreenFixture): number {
  const design = bundledDesign(screen)
  const row = db
    .query<{ id: number }, (string | number)[]>(
      `INSERT INTO slide_templates (name, width, height, layouts, global_settings, next_slide)
        VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .get(
      screen.name,
      design.width,
      design.height,
      JSON.stringify(design.layouts),
      JSON.stringify(design.globalSettings),
      JSON.stringify(design.nextSlide),
    )
  return (row as { id: number }).id
}

function insertScreen(db: Database, screen: ScreenFixture): void {
  db.run(
    `INSERT INTO screens
        (name, type, is_active, open_mode, is_fullscreen, always_on_top, close_on_escape,
         is_preview_screen, open_on_startup, show_chords, template_id, follows_presentation,
         sort_order, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, unixepoch(), unixepoch())`,
    [
      screen.name,
      screen.type,
      screen.isActive ? 1 : 0,
      screen.openMode,
      // A projection screen fills its display unless the fixture opts out.
      screen.isFullscreen === false ? 0 : 1,
      // Above other windows, so a web page can't cover the projection.
      screen.alwaysOnTop === false ? 0 : 1,
      screen.closeOnEscape ? 1 : 0,
      screen.isPreviewScreen ? 1 : 0,
      screen.openOnStartup === false ? 0 : 1,
      screen.showChords ? 1 : 0,
      insertTemplate(db, screen),
      screen.type === 'primary' || screen.type === 'kiosk' ? 1 : 0,
      screen.sortOrder,
    ],
  )
  log('debug', `Seeded screen: ${screen.name} (${screen.type})`)
}

/**
 * Seeds the default screens (default-screens.json) on an install without
 * screens, each with a template of its own: a copy of the bundled design of
 * its type, so a fresh install starts with today's factory design. The
 * Chords screen came later: an install that already had its screens gets it
 * once (seedOnce), so one deleted stays deleted.
 * @throws Error if seeding fails
 */
export function seedDefaultScreens(db: Database): void {
  const screens = defaultScreens as ScreenFixture[]
  const existing = db
    .query<{ count: number }, []>('SELECT COUNT(*) as count FROM screens')
    .get()
  const fresh = !existing?.count
  if (fresh) {
    log('info', 'Seeding default screens from fixtures...')
    for (const screen of screens) insertScreen(db, screen)
    log('info', `Seeded ${screens.length} default screens from fixtures`)
  }
  seedOnce(db, CHORDS_SCREEN, () => {
    if (fresh) return
    const chords = screens.find((screen) => screen.showChords)
    if (!chords) throw new Error('default-screens.json has no Chords screen')
    insertScreen(db, chords)
    log('info', 'Added the Chords screen')
  })
}
