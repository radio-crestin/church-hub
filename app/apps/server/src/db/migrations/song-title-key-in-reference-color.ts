import type { Database } from 'bun:sqlite'
import {
  type Box,
  boxPlacement,
  COLORS,
} from '../../service/presentation/default-design/designPrimitives'
import {
  SCREEN_LAYOUTS,
  STAGE_SONG_TITLE,
} from '../../service/presentation/default-design/screenLayouts'

const MIGRATION_KEY = 'song_title_key_in_reference_color_v1'

const SONG_KINDS = ['song', 'song_first_slide', 'song_last_slide'] as const

/** The title's default colour until now. */
const OLD_TITLE_COLOR = '#cbd3de'
/** The key's default colour and fonts before the factory design; a key in the
 * factory's own font was made gold, so there white is somebody's choice. */
const OLD_KEY_COLOR = '#ffffff'
const OLD_KEY_FONTS = ['system-ui', 'Times New Roman']
/** Where the stage design put the title: at the top, by the clock. */
const OLD_STAGE_TITLE: Box = { top: 3, right: 32, bottom: 89, left: 30 }

const SIDES = ['top', 'right', 'bottom', 'left'] as const

interface Element {
  constraints?: Partial<
    Record<
      (typeof SIDES)[number],
      { enabled?: boolean; value?: number; unit?: string }
    >
  >
  style?: { color?: string; fontFamily?: string; alignment?: string }
}
type Layouts = Record<string, Record<string, Element | undefined> | undefined>

function log(message: string, level: 'info' | 'warning' = 'info') {
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[song-title-key-in-reference-color:${level}] ${message}`)
}

function sitsIn(element: Element, box: Box): boolean {
  return SIDES.every((side) => {
    const edge = element.constraints?.[side]
    return edge?.enabled && edge.unit === '%' && edge.value === box[side]
  })
}

const hasColor = (element: Element, color: string) =>
  element.style?.color?.toLowerCase() === color

/** The template's own Bible reference colour; the gold where it is plain white. */
function referenceColor(layouts: Layouts): string {
  const color = layouts.bible?.referenceText?.style?.color
  return color && color.toLowerCase() !== '#ffffff' ? color : COLORS.accent
}

/** Updates what still is the old default; true if anything changed. */
function updateLayouts(layouts: Layouts, onStage: boolean): boolean {
  let changed = false
  const color = referenceColor(layouts)
  for (const kind of SONG_KINDS) {
    const key = layouts[kind]?.songKey
    if (
      !key?.style ||
      !hasColor(key, OLD_KEY_COLOR) ||
      !OLD_KEY_FONTS.includes(key.style.fontFamily ?? '')
    )
      continue
    key.style.color = color
    changed = true
  }

  const title = layouts.song?.songTitle
  if (!title?.style) return changed
  if (hasColor(title, OLD_TITLE_COLOR)) {
    title.style.color = color
    changed = true
  }
  // A stage screen from before the title existed was given the projector's
  // place for it, which there is behind the next slide's words.
  const misplaced =
    sitsIn(title, OLD_STAGE_TITLE) ||
    (onStage && sitsIn(title, SCREEN_LAYOUTS.primary.songTitle.box))
  if (misplaced) {
    Object.assign(title, boxPlacement(STAGE_SONG_TITLE.box))
    if (title.style.alignment === 'center')
      title.style.alignment = STAGE_SONG_TITLE.alignment
    changed = true
  }
  return changed
}

/**
 * The template's layouts updated, or null when there is nothing to update. The
 * API saves layouts as they come, so one may hold anything (a number for a
 * colour, null): it stays as it is, for it must never keep the app from starting.
 */
function updatedLayouts(template: {
  id: number
  layouts: string
  stage: number
}): string | null {
  try {
    const layouts = JSON.parse(template.layouts) as Layouts
    return updateLayouts(layouts, template.stage === 1)
      ? JSON.stringify(layouts)
      : null
  } catch (error) {
    log(`Template ${template.id} left as it is: ${error}`, 'warning')
    return null
  }
}

/**
 * The song's title and key take the Bible reference's colour, and the stage's
 * title sits at the bottom like on the other screens. Each value changes only
 * where a template still holds the old default: a colour or place the church
 * chose stays, and a title that is off stays off. Runs once.
 */
export function songTitleKeyInReferenceColor(db: Database): void {
  if (db.query('SELECT 1 FROM app_settings WHERE key = ?').get(MIGRATION_KEY))
    return
  // The bundled ones are written again on every start (seedBundledTemplates).
  const templates = db
    .query<{ id: number; layouts: string; stage: number }, []>(
      `SELECT id, layouts,
          EXISTS (SELECT 1 FROM screens WHERE template_id = slide_templates.id AND type = 'stage')
          AND NOT EXISTS (SELECT 1 FROM screens WHERE template_id = slide_templates.id AND type <> 'stage') AS stage
        FROM slide_templates WHERE bundled_key IS NULL`,
    )
    .all()
  db.transaction(() => {
    let updated = 0
    for (const template of templates) {
      const layouts = updatedLayouts(template)
      if (!layouts) continue
      db.run(
        'UPDATE slide_templates SET layouts = ?, updated_at = unixepoch() WHERE id = ?',
        [layouts, template.id],
      )
      updated++
    }
    db.run(
      'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
      [MIGRATION_KEY, JSON.stringify({ updated })],
    )
    log(`Song title and key updated on ${updated} template(s)`)
  })()
}
