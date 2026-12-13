/**
 * Script to dump database configurations to fixture files.
 * Run with: bun run fixtures (`-- --out <dir>` writes them there instead)
 *
 * Dumps:
 * - Screens (their designs are the factory design of their type, never dumped)
 * - Songs (with slides), with Romanian's comma-below letters (fixSongLetters)
 * - Song categories
 * - Bible translations, a Romanian one with comma-below letters
 * - App settings (sidebar config, search synonyms, appearance, etc.)
 */

import { join, resolve } from 'node:path'
import { fixSongLetters, toCommaBelow } from '@church-hub/song-formats'

import { sanitizeSettingValue } from './sanitize-setting-value'
import type { FixtureScreenType, ScreenFixture } from './screen-fixture'
import { writeFixture } from './write-fixture'
import Database from 'bun:sqlite'
import { getDatabasePath } from '../../utils/paths'

// Use the same database path as the dev server
const DB_PATH = getDatabasePath()

/** Where the fixtures go: `--out <dir>`, else next to this script. */
function outputDir(): string {
  const at = process.argv.indexOf('--out')
  if (at === -1) return import.meta.dir
  const dir = process.argv[at + 1]
  if (!dir) throw new Error('--out needs a directory')
  return resolve(dir)
}

const FIXTURES_DIR = outputDir()

// ============================================================================
// Types
// ============================================================================

interface ScreenRow {
  id: number
  name: string
  type: FixtureScreenType
  is_active: number
  open_mode: string
  is_fullscreen: number
  close_on_escape: number
  always_on_top: number
  is_preview_screen: number
  open_on_startup: number
  sort_order: number
}

interface SongCategoryRow {
  id: number
  name: string
  priority: number
}

interface SongCategoryFixture {
  name: string
  priority: number
}

interface SongRow {
  id: number
  title: string
  category_id: number | null
  source_filename: string | null
  author: string | null
  copyright: string | null
  ccli: string | null
  tempo: string | null
  time_signature: string | null
  theme: string | null
  alt_theme: string | null
  hymn_number: string | null
  key_line: string | null
  presentation_order: string | null
  presentation_count: number
  last_presented_at: number | null
  last_manual_edit: number | null
}

interface SongFixture {
  title: string
  categoryName: string | null
  sourceFilename: string | null
  author: string | null
  copyright: string | null
  ccli: string | null
  tempo: string | null
  timeSignature: string | null
  theme: string | null
  altTheme: string | null
  hymnNumber: string | null
  keyLine: string | null
  presentationOrder: string | null
  presentationCount: number
  lastPresentedAt: number | null
  lastManualEdit: number | null
  slides: Array<{
    content: string
    label: string | null
    sortOrder: number
  }>
}

interface BibleTranslationRow {
  id: number
  name: string
  abbreviation: string
  language: string
  source_filename: string | null
}

interface BibleBookRow {
  id: number
  translation_id: number
  book_code: string
  book_name: string
  book_order: number
  chapter_count: number
}

interface BibleVerseFixture {
  chapter: number
  verse: number
  text: string
}

interface BibleBookFixture {
  bookCode: string
  bookName: string
  bookOrder: number
  chapterCount: number
  verses: BibleVerseFixture[]
}

interface BibleTranslationFixture {
  name: string
  abbreviation: string
  language: string
  sourceFilename: string | null
  books: BibleBookFixture[]
}

interface AppSettingRow {
  id: number
  key: string
  value: string
}

interface AppSettingFixture {
  key: string
  value: string
}

// ============================================================================
// Dump Functions
// ============================================================================

/**
 * The screens only: a fresh install draws each with the factory design of its
 * type, so a dump never freezes one machine's designs into every new install.
 */
function dumpScreens(db: Database): void {
  const screens = db
    .query('SELECT * FROM screens ORDER BY sort_order')
    .all() as ScreenRow[]

  if (screens.length === 0) {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log('No screens found in database.')
    return
  }

  // Every field seed-screens reads, so a dump never drops one.
  const fixtures: Required<ScreenFixture>[] = screens.map((screen) => ({
    name: screen.name,
    type: screen.type,
    isActive: screen.is_active === 1,
    openMode: screen.open_mode,
    isFullscreen: screen.is_fullscreen === 1,
    closeOnEscape: screen.close_on_escape === 1,
    alwaysOnTop: screen.always_on_top === 1,
    isPreviewScreen: screen.is_preview_screen === 1,
    openOnStartup: screen.open_on_startup === 1,
    sortOrder: screen.sort_order,
  }))

  const outputPath = join(FIXTURES_DIR, 'default-screens.json')
  writeFixture(outputPath, fixtures)

  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(`✓ Dumped ${fixtures.length} screen(s) to default-screens.json`)
}

function dumpSongCategories(db: Database): void {
  const categories = db
    .query('SELECT * FROM song_categories ORDER BY priority, name')
    .all() as SongCategoryRow[]

  if (categories.length === 0) {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log('No song categories found in database.')
    return
  }

  const fixtures: SongCategoryFixture[] = categories.map((cat) => ({
    name: cat.name,
    priority: cat.priority,
  }))

  const outputPath = join(FIXTURES_DIR, 'default-song-categories.json')
  writeFixture(outputPath, fixtures)

  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(
    `✓ Dumped ${fixtures.length} song category(ies) to default-song-categories.json`,
  )
}

function dumpSongs(db: Database): void {
  // Get category mapping for looking up names
  const categories = db
    .query('SELECT id, name FROM song_categories')
    .all() as Array<{ id: number; name: string }>

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]))

  const songs = db
    .query('SELECT * FROM songs ORDER BY title')
    .all() as SongRow[]

  if (songs.length === 0) {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log('No songs found in database.')
    return
  }

  const fixtures: SongFixture[] = []

  for (const song of songs) {
    const slides = db
      .query(
        'SELECT content, label, sort_order FROM song_slides WHERE song_id = ? ORDER BY sort_order',
      )
      .all(song.id) as Array<{
      content: string
      label: string | null
      sort_order: number
    }>

    const fixture: SongFixture = {
      title: song.title,
      categoryName: song.category_id
        ? (categoryMap.get(song.category_id) ?? null)
        : null,
      sourceFilename: song.source_filename,
      author: song.author,
      copyright: song.copyright,
      ccli: song.ccli,
      tempo: song.tempo,
      timeSignature: song.time_signature,
      theme: song.theme,
      altTheme: song.alt_theme,
      hymnNumber: song.hymn_number,
      keyLine: song.key_line,
      presentationOrder: song.presentation_order,
      presentationCount: song.presentation_count,
      lastPresentedAt: song.last_presented_at,
      lastManualEdit: song.last_manual_edit,
      slides: slides.map((s) => ({
        content: s.content,
        label: s.label,
        sortOrder: s.sort_order,
      })),
    }

    fixtures.push(fixSongLetters(fixture))
  }

  const outputPath = join(FIXTURES_DIR, 'default-songs.json')
  writeFixture(outputPath, fixtures)

  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(`✓ Dumped ${fixtures.length} song(s) to default-songs.json`)
}

/** A Romanian text with comma-below letters; other languages as they are. */
const lettersOf = (language: string) =>
  language === 'ro' ? toCommaBelow : (text: string) => text

function dumpBibleTranslations(db: Database): void {
  const translations = db
    .query('SELECT * FROM bible_translations ORDER BY name')
    .all() as BibleTranslationRow[]

  if (translations.length === 0) {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log('No bible translations found in database.')
    return
  }

  const fixtures: BibleTranslationFixture[] = []

  for (const translation of translations) {
    // Get all books for this translation
    const books = db
      .query(
        'SELECT * FROM bible_books WHERE translation_id = ? ORDER BY book_order',
      )
      .all(translation.id) as BibleBookRow[]

    const bookFixtures: BibleBookFixture[] = []
    const letters = lettersOf(translation.language)

    for (const book of books) {
      // Get all verses for this book
      const verses = db
        .query(
          'SELECT chapter, verse, text FROM bible_verses WHERE book_id = ? ORDER BY chapter, verse',
        )
        .all(book.id) as BibleVerseFixture[]

      bookFixtures.push({
        bookCode: book.book_code,
        bookName: letters(book.book_name),
        bookOrder: book.book_order,
        chapterCount: book.chapter_count,
        verses: verses.map((verse) => ({
          ...verse,
          text: letters(verse.text),
        })),
      })
    }

    fixtures.push({
      name: translation.name,
      abbreviation: translation.abbreviation,
      language: translation.language,
      sourceFilename: translation.source_filename,
      books: bookFixtures,
    })

    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log(
      `  - ${translation.name}: ${books.length} books, ${bookFixtures.reduce((sum, b) => sum + b.verses.length, 0)} verses`,
    )
  }

  const outputPath = join(FIXTURES_DIR, 'default-bibles.json')
  writeFixture(outputPath, fixtures)

  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(
    `✓ Dumped ${fixtures.length} bible translation(s) to default-bibles.json`,
  )
}

function dumpAppSettings(db: Database): void {
  const settings = db
    .query('SELECT key, value FROM app_settings ORDER BY key')
    .all() as AppSettingRow[]

  if (settings.length === 0) {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log('No app settings found in database.')
    return
  }

  const fixtures: AppSettingFixture[] = settings.flatMap((s) => {
    const value = sanitizeSettingValue(s.key, s.value)
    return value === null ? [] : [{ key: s.key, value }]
  })

  const outputPath = join(FIXTURES_DIR, 'default-settings.json')
  writeFixture(outputPath, fixtures)

  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(
    `✓ Dumped ${fixtures.length} app setting(s) to default-settings.json`,
  )
}

// ============================================================================
// Main
// ============================================================================

function main(): void {
  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log('Dumping database fixtures...\n')
  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(`Database path: ${DB_PATH}`)
  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(`Output directory: ${FIXTURES_DIR}\n`)

  const db = new Database(DB_PATH)

  try {
    dumpScreens(db)
    dumpSongCategories(db)
    dumpSongs(db)
    dumpBibleTranslations(db)
    dumpAppSettings(db)

    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log('\n✓ All fixtures dumped successfully!')
  } finally {
    db.close()
  }
}

main()
