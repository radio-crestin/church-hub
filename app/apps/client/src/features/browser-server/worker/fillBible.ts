import {
  fetchBibleXml,
  RADIO_CRESTIN_BIBLES,
} from '~/features/phone-start/service/radioCrestinBible'
import {
  isFixtureShipped,
  loadFixtures,
  unloadFixtures,
} from './shims/readFixtureFile'
import { getRawDatabase } from '../../../../../server/src/db'
import { seedBibleTopics } from '../../../../../server/src/db/migrations/seed-bible-topics'
import {
  seedBibleTranslationsInSlices,
  unfinishedBibleIds,
} from '../../../../../server/src/db/migrations/seed-bibles'
import { isServiceUnreachable } from '../../../../../server/src/service/backend'
import { deleteTranslationInSlices } from '../../../../../server/src/service/bible/delete/deleteTranslationInSlices'
import { parseHolyBibleXml } from '../../../../../server/src/service/bible/import-holy-bible-xml'
import { resetVerseSearchState } from '../../../../../server/src/service/bible/text-search/verseSearchState'
import {
  type CloudBibles,
  findCloudBibles,
  takeCloudBibles,
} from '../../../../../server/src/service/cloud-bibles/takeCloudBibles'
import { getCloudIdentity } from '../../../../../server/src/service/sync/cloud/cloudIdentityStore'
import { setLibraryLoading } from '../../../../../server/src/service/sync/libraryLoading'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

/** The Bibles a database starts with, where no church has its own. */
const DEFAULT_BIBLES = 'default-bibles.json'
export const BIBLE_TOPICS = 'default-bible-topics.json'

/** Set once this database's Bible seed finished (app_settings, not synced). */
const BIBLE_SEEDED_KEY = 'browser_bible_seeded_v1'

const count = (sql: string, ...params: string[]) =>
  getRawDatabase()
    .query<{ n: number }, string[]>(sql)
    .get(...params)?.n ?? 0

/**
 * True when the database's Bible still has to be seeded: never seeded yet,
 * or a seed cut short (its unfinished translations dropped first, the
 * finished ones kept). Bibles the user deleted after the seed stay deleted.
 */
async function needsBible(): Promise<boolean> {
  const unfinished = unfinishedBibleIds(getRawDatabase())
  for (const id of unfinished) await deleteTranslationInSlices(id)
  if (unfinished.length > 0) return true
  if (
    count(
      'SELECT COUNT(*) AS n FROM app_settings WHERE key = ?',
      BIBLE_SEEDED_KEY,
    )
  ) {
    return false
  }
  // Seeded before this marker: whole, as that seed was never cut short.
  return count('SELECT COUNT(*) AS n FROM bible_translations') === 0
}

function markBibleSeeded(): void {
  getRawDatabase().run(
    'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
    [BIBLE_SEEDED_KEY, JSON.stringify({ success: true })],
  )
}

/**
 * The phone app ships no Bible text: a church whose PC published none yet
 * reads the public domain one in the phone's language.
 */
async function seedPublicBible(): Promise<void> {
  const language = navigator.language.startsWith('ro') ? 'ro' : 'en'
  const { name, abbreviation } = RADIO_CRESTIN_BIBLES[language]
  const { books } = parseHolyBibleXml(await fetchBibleXml(language), language)
  await seedBibleTranslationsInSlices(getRawDatabase(), [
    {
      name,
      abbreviation,
      language,
      sourceFilename: null,
      books: books.map(({ chapters, ...book }) => ({
        ...book,
        chapterCount: chapters.length,
        verses: chapters.flatMap(({ chapter, verses }) =>
          verses.map((verse) => ({ chapter, ...verse })),
        ),
      })),
    },
  ])
}

/** The church's Bibles in the cloud; null offline (this start goes without). */
async function churchBibles(readUrl: string): Promise<CloudBibles | null> {
  try {
    return await findCloudBibles(readUrl)
  } catch (error) {
    logger.info(`The church's Bibles could not be looked up: ${error}`)
    return null
  }
}

/**
 * The Bible of a database, downloaded and put in behind the pages: the
 * church's own translations, as its PC keeps them in the cloud, else the
 * ones the app starts with. `ofChurch`: the database is a church's copy.
 * False: the internet was gone, so it has to be tried again.
 */
export async function fillBible(
  ofChurch: boolean,
  stopped: () => boolean,
): Promise<boolean> {
  const readUrl = ofChurch ? (await getCloudIdentity())?.readUrl : undefined
  const church = readUrl ? await churchBibles(readUrl) : null
  const isWanted =
    church?.mayOpen !== false &&
    ((await needsBible()) || Boolean(church?.missing.length))
  if (!isWanted) {
    setLibraryLoading({ bible: false })
    return true
  }
  setLibraryLoading({ bible: true })
  try {
    const hasOwn = church !== null && church.bibles.length > 0
    await loadFixtures(hasOwn ? [BIBLE_TOPICS] : [DEFAULT_BIBLES, BIBLE_TOPICS])
    seedBibleTopics(getRawDatabase())
    if (readUrl && hasOwn) {
      await takeCloudBibles(readUrl, church, stopped)
    } else if (isFixtureShipped(DEFAULT_BIBLES)) {
      // The fixture translations missing (a seed cut short left the rest).
      await seedBibleTranslationsInSlices(getRawDatabase())
    } else if (ofChurch) {
      await seedPublicBible()
    }
    resetVerseSearchState()
    if (!stopped()) markBibleSeeded()
  } catch (error) {
    logger.warning(
      `The Bible could not be seeded: ${error instanceof Error ? error.message : error}`,
    )
    if (isServiceUnreachable(error)) {
      setLibraryLoading({ isStuck: true })
      return false
    }
  } finally {
    unloadFixtures()
  }
  setLibraryLoading({ bible: false, isStuck: false })
  return true
}
