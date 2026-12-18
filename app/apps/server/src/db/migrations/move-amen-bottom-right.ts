import type { Database } from 'bun:sqlite'
import { boxPlacement } from '../../service/presentation/default-design/designPrimitives'
import { STAGE_AMEN } from '../../service/presentation/default-design/screenLayouts'

const MIGRATION_KEY = 'move_amen_bottom_right_v1'

/** The last slide's lyrics end this far above the bottom, clear of the "Amin". */
const LYRICS_BOTTOM = STAGE_AMEN.box.bottom + 10

interface Edge {
  enabled?: boolean
  value?: number
  unit?: string
}

interface Placed {
  constraints?: { top?: Edge; bottom?: Edge }
  size?: { height?: number; heightUnit?: string }
  style?: Record<string, unknown>
}

function log(message: string) {
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[move-amen-bottom-right:info] ${message}`)
}

/** In the screen's top half, in % of it: where the stage design used to put it. */
function isUpTop(amen: Placed | undefined): boolean {
  const top = amen?.constraints?.top
  return !!top?.enabled && top.unit === '%' && (top.value ?? 100) < 50
}

/** The lyrics ending above the "Amin", when they ran down to it. */
function clearOfAmen(lyrics: Placed): Placed {
  const top = lyrics.constraints?.top
  const bottom = lyrics.constraints?.bottom
  if (!bottom?.enabled || bottom.unit !== '%') return lyrics
  if ((bottom.value ?? 0) >= LYRICS_BOTTOM) return lyrics
  return {
    ...lyrics,
    constraints: {
      ...lyrics.constraints,
      bottom: { ...bottom, value: LYRICS_BOTTOM },
    },
    ...(top?.enabled && top.unit === '%' && lyrics.size?.heightUnit === '%'
      ? {
          size: {
            ...lyrics.size,
            height: 100 - (top.value ?? 0) - LYRICS_BOTTOM,
          },
        }
      : {}),
  }
}

/**
 * "Amin" sits bottom-right on every screen. The stage design put it top-left,
 * over the song key's corner: each template whose last-slide "Amin" is still in
 * the screen's top half gets the stage's bottom-right place, and its last
 * slide's lyrics end above it. Runs once.
 */
export function moveAmenBottomRight(db: Database): void {
  if (db.query('SELECT 1 FROM app_settings WHERE key = ?').get(MIGRATION_KEY))
    return
  const templates = db
    .query<{ id: number; layouts: string }, []>(
      'SELECT id, layouts FROM slide_templates',
    )
    .all()
  const placement = boxPlacement(STAGE_AMEN.box)
  db.transaction(() => {
    let moved = 0
    for (const template of templates) {
      const layouts = JSON.parse(template.layouts) as Record<string, unknown>
      const last = layouts.song_last_slide as
        | (Record<string, unknown> & { amen?: Placed; mainText?: Placed })
        | undefined
      if (!last || !isUpTop(last.amen)) continue
      const amen = last.amen as Placed
      layouts.song_last_slide = {
        ...last,
        amen: {
          ...amen,
          ...placement,
          style: {
            ...amen.style,
            alignment: STAGE_AMEN.alignment,
            verticalAlignment: STAGE_AMEN.verticalAlignment,
          },
        },
        ...(last.mainText ? { mainText: clearOfAmen(last.mainText) } : {}),
      }
      db.run(
        'UPDATE slide_templates SET layouts = ?, updated_at = unixepoch() WHERE id = ?',
        [JSON.stringify(layouts), template.id],
      )
      moved++
    }
    db.run(
      'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
      [MIGRATION_KEY, JSON.stringify({ moved })],
    )
    log(`"Amin" moved bottom-right on ${moved} template(s)`)
  })()
}
