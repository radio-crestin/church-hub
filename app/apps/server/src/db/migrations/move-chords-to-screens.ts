import type { Database } from 'bun:sqlite'

const MIGRATION_KEY = 'move_chords_to_screens_v1'

/** The chord size a template gets when its old one can't be converted. */
const DEFAULT_CHORD_SCALE = 0.6

type SongLayout = Record<string, unknown> & {
  displayChords?: unknown
  chordFontSize?: unknown
  mainText?: { style?: { maxFontSize?: unknown } }
}

function log(message: string) {
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[move-chords-to-screens:info] ${message}`)
}

/**
 * The old chord size in px as a share of the lyrics size: the renderer drew
 * the lyrics at about 0.6 of their largest size, so that is what the chords
 * were measured against. Kept between 0.4 and 1, to two decimals.
 */
function chordScaleOf(song: SongLayout): number {
  const px = Number(song.chordFontSize)
  const lyrics = Number(song.mainText?.style?.maxFontSize)
  if (!(px > 0) || !(lyrics > 0)) return DEFAULT_CHORD_SCALE
  const scale = Math.round((px / (0.6 * lyrics)) * 100) / 100
  return Math.min(1, Math.max(0.4, scale))
}

/** The song layout without the template's chord switch, its size converted. */
function convertSong(song: SongLayout): SongLayout {
  const { displayChords: _shown, chordFontSize, ...rest } = song
  if (chordFontSize === undefined) return rest
  return { ...rest, chordScale: chordScaleOf(song) }
}

interface TemplateRow {
  id: number
  layouts: string
}

/**
 * Chords are shown per screen now (screens.show_chords), not per template:
 * a screen whose template had `song.displayChords` on gets the switch on,
 * then every template loses `displayChords` and has its chord size in px
 * (`chordFontSize`) turned into a share of the lyrics size (`chordScale`).
 * After move-screen-layouts-into-templates, so every screen has a template.
 * Runs once.
 */
export function moveChordsToScreens(db: Database): void {
  if (db.query('SELECT 1 FROM app_settings WHERE key = ?').get(MIGRATION_KEY))
    return
  const templates = db
    .query<TemplateRow, []>('SELECT id, layouts FROM slide_templates')
    .all()
  db.transaction(() => {
    let screensOn = 0
    let converted = 0
    for (const template of templates) {
      const layouts = JSON.parse(template.layouts) as Record<string, unknown>
      const song = layouts.song as SongLayout | undefined
      if (!song || !('displayChords' in song || 'chordFontSize' in song))
        continue
      if (song.displayChords === true) {
        screensOn += db.run(
          'UPDATE screens SET show_chords = 1 WHERE template_id = ?',
          [template.id],
        ).changes
      }
      layouts.song = convertSong(song)
      db.run(
        'UPDATE slide_templates SET layouts = ?, updated_at = unixepoch() WHERE id = ?',
        [JSON.stringify(layouts), template.id],
      )
      converted++
    }
    db.run(
      'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
      [MIGRATION_KEY, JSON.stringify({ screensOn, converted })],
    )
    log(`Chords on ${screensOn} screen(s), ${converted} template(s) converted`)
  })()
}
