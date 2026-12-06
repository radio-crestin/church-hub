import type { Database } from 'bun:sqlite'
import { factoryTransitions } from '../../service/presentation/default-design/factoryTransitions'
import type { ScreenType } from '../../service/presentation/types'

const MIGRATION_KEY = 'smooth_factory_slide_dissolve_v1'
const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[smooth-factory-slide-dissolve:${level}] ${message}`)
}

/** The ease-out both halves of the old slide crossfade used. */
const OLD_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'

type Transition = { type?: string; duration?: number; easing?: string }

/**
 * The slide crossfade the factory shipped from #273 to #347, as
 * "in/out" signatures, with the screen type it came from: the main
 * projection's (also the kiosk's) and the livestream overlay's.
 */
const OLD_FACTORY: [string, ScreenType][] = [
  [`fade/400/${OLD_EASE}|fade/350/${OLD_EASE}`, 'primary'],
  [`fade/350/${OLD_EASE}|fade/300/${OLD_EASE}`, 'livestream'],
]

function signature(transition: unknown): string {
  const { type, duration, easing } = (transition ?? {}) as Transition
  return `${type}/${duration}/${easing}`
}

/** The screen type whose old factory crossfade the element still has, exactly. */
function oldFactoryTypeOf(element: Record<string, unknown>): ScreenType | null {
  const pair = `${signature(element.slideTransitionIn)}|${signature(element.slideTransitionOut)}`
  return OLD_FACTORY.find(([old]) => old === pair)?.[1] ?? null
}

/** Gives every element of the layouts still on the old crossfade the new dissolve. */
function smoothLayouts(layouts: Record<string, unknown>): boolean {
  let changed = false
  for (const layout of Object.values(layouts)) {
    if (!layout || typeof layout !== 'object') continue
    for (const element of Object.values(layout as Record<string, unknown>)) {
      if (!element || typeof element !== 'object') continue
      const fields = element as Record<string, unknown>
      const screenType = oldFactoryTypeOf(fields)
      if (!screenType) continue
      const { slideTransitionIn, slideTransitionOut } =
        factoryTransitions(screenType)
      Object.assign(fields, { slideTransitionIn, slideTransitionOut })
      changed = true
    }
  }
  return changed
}

function isApplied(db: Database): boolean {
  return !!db
    .query('SELECT 1 FROM app_settings WHERE key = ?')
    .get(MIGRATION_KEY)
}

/**
 * Moves the church's templates (the screens' layouts live in them; bundled
 * ones are rewritten on every start) from the old factory slide crossfade,
 * where both texts changed in the first tenth of a second, to the current
 * dissolve (default-design/factoryTransitions.ts). Only exact old factory
 * values move: a transition someone chose in the screen editor stays. Runs
 * once.
 */
export function smoothFactorySlideDissolve(db: Database): void {
  if (isApplied(db)) {
    log('debug', 'Already applied, skipping')
    return
  }
  const rows = db
    .query<{ id: number; layouts: string }, []>(
      'SELECT id, layouts FROM slide_templates WHERE bundled_key IS NULL',
    )
    .all()

  db.run('BEGIN TRANSACTION')
  try {
    let upgraded = 0
    for (const row of rows) {
      const layouts = JSON.parse(row.layouts) as Record<string, unknown>
      if (!smoothLayouts(layouts)) continue
      db.run(
        'UPDATE slide_templates SET layouts = ?, updated_at = unixepoch() WHERE id = ?',
        [JSON.stringify(layouts), row.id],
      )
      upgraded++
    }
    db.run(
      'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
      [MIGRATION_KEY, JSON.stringify({ templatesUpgraded: upgraded })],
    )
    db.run('COMMIT')
    log('info', `The slide dissolve on ${upgraded} template(s)`)
  } catch (error) {
    db.run('ROLLBACK')
    log('error', `Failed: ${error}`)
    throw error
  }
}
