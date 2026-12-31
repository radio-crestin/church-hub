import type { Database } from 'bun:sqlite'
import { inSlices } from '../../utils/requestPriority'
import defaultBiblesFile from '../fixtures/default-bibles.json' with {
  type: 'file',
}
import { readFixtureFile } from '../fixtures/readFixtureFile'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: seed logging
  console.log(`[seed-bibles:${level}] ${message}`)
}

interface BibleVerseFixture {
  chapter: number
  verse: number
  text: string
}

interface BibleBookFixture {
  /** The book's row where it comes from (a church's own Bible), kept when free. */
  id?: number
  bookCode: string
  bookName: string
  bookOrder: number
  chapterCount: number
  verses: BibleVerseFixture[]
}

export interface BibleTranslationFixture {
  /** The translation's row where it comes from (a church's own Bible), kept when free. */
  id?: number
  name: string
  abbreviation: string
  language: string
  sourceFilename: string | null
  books: BibleBookFixture[]
}

/** The prepared inserts a seed runs, for one database. */
function bibleInserts(db: Database) {
  // Created at 0 until its last book is in (unfinished).
  const insertTranslation = db.prepare(
    `INSERT INTO bible_translations
      (id, name, abbreviation, language, source_filename, created_at, updated_at)
      VALUES ((SELECT ?1 WHERE NOT EXISTS (SELECT 1 FROM bible_translations WHERE id = ?1)),
              ?2, ?3, ?4, ?5, ?6, unixepoch())`,
  )
  const finishTranslation = db.prepare(
    'UPDATE bible_translations SET created_at = unixepoch() WHERE id = ?',
  )
  const insertBook = db.prepare(
    `INSERT INTO bible_books
      (id, translation_id, book_code, book_name, book_order, chapter_count, created_at)
      VALUES ((SELECT ?1 WHERE NOT EXISTS (SELECT 1 FROM bible_books WHERE id = ?1)),
              ?2, ?3, ?4, ?5, ?6, unixepoch())`,
  )
  const insertVerse = db.prepare(
    `INSERT INTO bible_verses
      (translation_id, book_id, chapter, verse, text, created_at)
      VALUES (?, ?, ?, ?, ?, unixepoch())`,
  )
  const indexVerse = db.prepare(
    'INSERT INTO bible_verses_fts (rowid, text) VALUES (?, ?)',
  )
  const findTranslationByAbbrev = db.prepare<{ id: number }, [string]>(
    'SELECT id FROM bible_translations WHERE abbreviation = ?',
  )

  return {
    /**
     * The translation's row; null when it is there already. `unfinished`:
     * dated 0 until `finish`, so a seed cut short is found (unfinishedBibleIds).
     */
    translation(
      translation: BibleTranslationFixture,
      { unfinished = false } = {},
    ): number | null {
      if (findTranslationByAbbrev.get(translation.abbreviation)) {
        log(
          'debug',
          `Bible translation already exists: ${translation.abbreviation}, skipping`,
        )
        return null
      }
      const tResult = insertTranslation.run(
        translation.id ?? null,
        translation.name,
        translation.abbreviation,
        translation.language,
        translation.sourceFilename,
        unfinished ? 0 : Math.floor(Date.now() / 1000),
      )
      const translationId = Number(tResult.lastInsertRowid)
      if (!translationId) {
        throw new Error(
          `[seed-bibles] Failed to insert Bible translation '${translation.name}' (${translation.abbreviation}). The bible_translations table may be missing required columns.`,
        )
      }
      return translationId
    },
    /** A book's row; its verses go in after (verses). */
    book(translationId: number, book: BibleBookFixture): number {
      const bResult = insertBook.run(
        book.id ?? null,
        translationId,
        book.bookCode,
        book.bookName,
        book.bookOrder,
        book.chapterCount,
      )
      const bookId = Number(bResult.lastInsertRowid)
      if (!bookId) {
        throw new Error(
          `[seed-bibles] Failed to insert book '${book.bookName}'. The bible_books table may be missing required columns.`,
        )
      }
      return bookId
    },
    /** Verses of a book; `indexed`: in the search index too, as they go in. */
    verses(
      translationId: number,
      bookId: number,
      verses: BibleVerseFixture[],
      { indexed = false } = {},
    ): void {
      for (const verse of verses) {
        const { lastInsertRowid } = insertVerse.run(
          translationId,
          bookId,
          verse.chapter,
          verse.verse,
          verse.text,
        )
        if (indexed) indexVerse.run(lastInsertRowid, verse.text)
      }
    },
    finish(translationId: number): void {
      finishTranslation.run(translationId)
    },
  }
}

/** The fixture's translations (none when it wasn't loaded). */
function fixtureTranslations(): BibleTranslationFixture[] {
  const translations =
    readFixtureFile<BibleTranslationFixture[]>(defaultBiblesFile)
  if (!Array.isArray(translations) || translations.length === 0) {
    log('info', 'No Bible fixtures available, skipping seed')
    return []
  }
  return translations
}

/** The fixture's translations, when the database has none yet. */
function translationsToSeed(db: Database): BibleTranslationFixture[] {
  const existingCount = db
    .query<{ count: number }, []>(
      'SELECT COUNT(*) as count FROM bible_translations',
    )
    .get()?.count
  if (existingCount && existingCount > 0) {
    log(
      'info',
      `Bible translations already seeded (${existingCount} translations), skipping`,
    )
    return []
  }
  return fixtureTranslations()
}

/**
 * Seeds default bible translations with books and verses from fixture file.
 * Uses abbreviation uniqueness to avoid duplicates on subsequent runs.
 *
 * To update fixtures:
 * 1. Import bibles in the UI
 * 2. Run: bun run fixtures
 * @returns whether it seeded them: false when they were already in
 * @throws Error if seeding fails
 */
export function seedBibleTranslations(db: Database): boolean {
  try {
    const translations = translationsToSeed(db)
    if (translations.length === 0) return false

    log(
      'info',
      `Seeding ${translations.length} Bible translation(s) from fixtures...`,
    )

    // Prepared statements + a single transaction collapse ~62k implicit
    // commits into one. On Windows the row-at-a-time path crawled past
    // 100 s and blew the smoke test budget — same shape of bug seed-
    // songs hit. lastInsertRowid avoids the redundant SELECT after each
    // INSERT.
    const insert = bibleInserts(db)
    let seededCount = 0
    const seedAll = db.transaction(() => {
      for (const translation of translations) {
        const translationId = insert.translation(translation)
        if (translationId === null) continue
        for (const book of translation.books) {
          insert.verses(
            translationId,
            insert.book(translationId, book),
            book.verses,
          )
        }
        log('debug', `Seeded bible: ${translation.name}`)
        seededCount++
      }
    })
    seedAll()

    // Populate the full-text search index. `bible_verses_fts` is an external-
    // content FTS5 table (content=bible_verses), so inserting verses above does
    // NOT index them — the import path indexes explicitly and so must the seed,
    // otherwise Bible search returns nothing on a fresh install.
    if (seededCount > 0) {
      log('info', 'Building Bible full-text search index...')
      db.run("INSERT INTO bible_verses_fts(bible_verses_fts) VALUES('rebuild')")
    }

    log('info', `Seeded ${seededCount} bible translation(s) from fixtures`)
    return true
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error during seeding'
    throw new Error(
      `[seed-bibles] Failed to seed Bible translations: ${message}. Ensure the 'bible_translations', 'bible_books', and 'bible_verses' tables exist with correct schema.`,
    )
  }
}

/** Verses per step of a sliced seed: a step never outlasts its slice much. */
const VERSES_PER_STEP = 200

/** A translation's seed as small steps: each book's row, then its verses. */
function seedSteps(translation: BibleTranslationFixture) {
  return translation.books.flatMap((book) => {
    const steps: {
      book: BibleBookFixture
      verses: BibleVerseFixture[] | null
    }[] = [{ book, verses: null }]
    for (let at = 0; at < book.verses.length; at += VERSES_PER_STEP) {
      steps.push({ book, verses: book.verses.slice(at, at + VERSES_PER_STEP) })
    }
    return steps
  })
}

/**
 * Translations a sliced seed started and never finished (the page closed):
 * deleted, then seeded again.
 */
export function unfinishedBibleIds(db: Database): number[] {
  return db
    .query<{ id: number }, []>(
      'SELECT id FROM bible_translations WHERE created_at = 0',
    )
    .all()
    .map((row) => row.id)
}

/**
 * The same seed behind pages the app already answers (a browser's database,
 * whose Bible downloads after it opened): a few hundred verses per transaction,
 * each indexed for search as it goes in, yielding to requests between them.
 * Every translation missing is put in first, unfinished until its last book
 * is in: a seed cut short always leaves one to find. `translations`: others
 * than the fixture's (a church's own, takeCloudBibles).
 */
export async function seedBibleTranslationsInSlices(
  db: Database,
  translations = fixtureTranslations(),
): Promise<void> {
  const insert = bibleInserts(db)
  const started = db.transaction(() =>
    translations.map(
      (translation) =>
        [
          translation,
          insert.translation(translation, { unfinished: true }),
        ] as const,
    ),
  )()
  for (const [translation, translationId] of started) {
    if (translationId === null) continue
    let bookId = 0
    await inSlices(
      seedSteps(translation),
      (step) => {
        if (step.verses === null) bookId = insert.book(translationId, step.book)
        else {
          insert.verses(translationId, bookId, step.verses, { indexed: true })
        }
      },
      (run) => db.transaction(run)(),
    )
    insert.finish(translationId)
    log('info', `Seeded bible: ${translation.name}`)
  }
}
