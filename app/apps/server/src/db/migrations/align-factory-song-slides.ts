import type { Database } from 'bun:sqlite'
import { getDefaultContentConfig } from '../../service/presentation/default-design/getDefaultContentConfig'
import type { ContentType, ScreenType } from '../../service/presentation/types'

const MIGRATION_KEY = 'align_factory_song_slides_v1'
const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[align-factory-song-slides:${level}] ${message}`)
}

type Element = Record<string, unknown> & { style: Record<string, unknown> }
type Layouts = Record<string, Record<string, unknown> | undefined>

/** The screen types whose factory lyrics and Amin used to be centred. */
const CENTRED_TYPES: ScreenType[] = ['primary', 'livestream', 'kiosk']

/** Elements this migration moves, and the slide kinds that hold them. */
const TARGETS: { element: string; kinds: ContentType[] }[] = [
  {
    element: 'mainText',
    kinds: ['song', 'song_first_slide', 'song_last_slide'],
  },
  { element: 'amen', kinds: ['song', 'song_last_slide'] },
]

/** Changed by other migrations and the theme picker, so never compared. */
const IGNORED_KEYS = new Set([
  'animationIn',
  'animationOut',
  'slideTransitionIn',
  'slideTransitionOut',
  'hidden',
])

/** The element as sorted JSON, without the keys that are never compared. */
function signature(element: Record<string, unknown>): string {
  const sorted = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sorted)
    if (!value || typeof value !== 'object') return value
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
    )
  }
  const compared = Object.fromEntries(
    Object.entries(element).filter(([key]) => !IGNORED_KEYS.has(key)),
  )
  return JSON.stringify(sorted(compared))
}

/**
 * For one element of one slide kind: the old factory element of each screen
 * type (today's, centred) as a signature, mapped to today's alignment.
 */
function oldFactorySignatures(
  kind: ContentType,
  name: string,
): Map<string, unknown> {
  const signatures = new Map<string, unknown>()
  for (const type of CENTRED_TYPES) {
    const current = getDefaultContentConfig(kind, type)[name] as
      | Element
      | undefined
    if (!current) continue
    const old = { ...current, style: { ...current.style, alignment: 'center' } }
    signatures.set(signature(old), current.style.alignment)
  }
  return signatures
}

/** A template whose verses read left; a theme with centred verses keeps centred songs. */
function hasLeftAlignedVerses(layouts: Layouts): boolean {
  const verse = layouts.bible?.contentText as Element | undefined
  return verse?.style?.alignment === 'left'
}

/** Aligns a template's untouched factory song elements; true if any changed. */
function alignTemplate(layouts: Layouts): boolean {
  let changed = false
  for (const { element, kinds } of TARGETS) {
    if (element === 'mainText' && !hasLeftAlignedVerses(layouts)) continue
    for (const kind of kinds) {
      const stored = layouts[kind]?.[element] as Element | undefined
      if (!stored?.style) continue
      const alignment = oldFactorySignatures(kind, element).get(
        signature(stored),
      )
      if (!alignment) continue
      stored.style.alignment = alignment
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
 * Song lyrics now sit left like the Bible and the "Amin" bottom-right. The
 * church's templates (each screen's own, its OBS scenes', the ones it made)
 * get the new alignment only where a song element is still exactly the old
 * centred factory element of a screen type: any change made to it — a font,
 * a size, a box, a colour, the alignment itself — keeps it as it is. Lyrics
 * move only in a template whose Bible verses are left-aligned. Runs once, so
 * a centre chosen afterwards stays.
 */
export function alignFactorySongSlides(db: Database): void {
  if (isApplied(db)) {
    log('debug', 'Already applied, skipping')
    return
  }
  db.transaction(() => {
    const rows = db
      .query<{ id: number; layouts: string }, []>(
        'SELECT id, layouts FROM slide_templates WHERE bundled_key IS NULL',
      )
      .all()
    let aligned = 0
    for (const row of rows) {
      const layouts = JSON.parse(row.layouts) as Layouts
      if (!alignTemplate(layouts)) continue
      db.run(
        'UPDATE slide_templates SET layouts = ?, updated_at = unixepoch() WHERE id = ?',
        [JSON.stringify(layouts), row.id],
      )
      aligned++
    }
    db.run(
      'INSERT INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
      [MIGRATION_KEY, JSON.stringify({ templatesAligned: aligned })],
    )
    log('info', `Aligned the factory song slides of ${aligned} template(s)`)
  })()
}
