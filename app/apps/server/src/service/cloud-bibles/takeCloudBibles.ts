import type { CloudBible } from './types'
import { getRawDatabase } from '../../db'
import {
  type BibleTranslationFixture,
  seedBibleTranslationsInSlices,
} from '../../db/migrations/seed-bibles'
import { createLogger } from '../../utils/logger'
import { broadcastSettingsUpdated } from '../../websocket'
import { deleteTranslationInSlices } from '../bible/delete/deleteTranslationInSlices'
import { getSetting, upsertSetting } from '../settings'
import { readGzip } from '../sync/cloud/readGzip'

const logger = createLogger('cloud-bibles')

/** The church's Bibles this device took, by file (app_settings, not synced). */
const TAKEN_KEY = 'cloud_bibles_taken'
const SELECTED_KEY = 'selected_bible_translations'

/** hash → the translation's row here. */
type Taken = Record<string, number>

const readTaken = (): Taken =>
  JSON.parse(getSetting('app_settings', TAKEN_KEY)?.value ?? '{}') as Taken

const saveTaken = (taken: Taken) =>
  upsertSetting('app_settings', {
    key: TAKEN_KEY,
    value: JSON.stringify(taken),
  })

/** This device's row of a translation, by its abbreviation. */
const rowOf = (abbreviation: string) =>
  getRawDatabase()
    .query<{ id: number }, [string]>(
      'SELECT id FROM bible_translations WHERE abbreviation = ?',
    )
    .get(abbreviation)?.id ?? null

/** The abbreviations of the translations read here. */
function selectedAbbreviations(): string[] {
  const { translationIds = [] } = JSON.parse(
    getSetting('app_settings', SELECTED_KEY)?.value ?? '{}',
  ) as { translationIds?: number[] }
  const find = getRawDatabase().query<{ abbreviation: string }, [number]>(
    'SELECT abbreviation FROM bible_translations WHERE id = ?',
  )
  return translationIds.flatMap((id) => find.get(id)?.abbreviation ?? [])
}

/** Goes on reading the same translations, or the church's first one. */
function select(abbreviations: string[], bibles: CloudBible[]): void {
  const same = abbreviations.flatMap(
    (abbreviation) => rowOf(abbreviation) ?? [],
  )
  const first = bibles[0] && rowOf(bibles[0].abbreviation)
  const translationIds = same.length > 0 ? same : first ? [first] : []
  if (translationIds.length === 0) return
  upsertSetting('app_settings', {
    key: SELECTED_KEY,
    value: JSON.stringify({ translationIds }),
  })
  broadcastSettingsUpdated('app_settings', SELECTED_KEY)
}

export interface CloudBibles {
  /** Whether this device's user may open the Bible at all. */
  mayOpen: boolean
  /** The church's translations; none when its PC published none. */
  bibles: CloudBible[]
  /** Those not taken yet. */
  missing: CloudBible[]
}

/** The church's Bibles, as its PC published them. Throws offline. */
export async function findCloudBibles(readUrl: string): Promise<CloudBibles> {
  const response = await fetch(`${readUrl}/bibles/index.json`)
  if (response.status === 403) {
    return { mayOpen: false, bibles: [], missing: [] }
  }
  // A service from before Bibles were kept.
  if (response.status === 404) return { mayOpen: true, bibles: [], missing: [] }
  if (!response.ok) throw new Error(`Bibles: ${response.status}`)
  const { bibles } = (await response.json()) as { bibles: CloudBible[] }
  const taken = readTaken()
  return {
    mayOpen: true,
    bibles,
    missing: bibles.filter(({ hash }) => !(hash in taken)),
  }
}

/**
 * Brings the church's Bibles onto this device (a phone or a browser with
 * the PC off), one at a time, in place of the ones of the same name, and
 * drops those the church no longer has. One the user deletes here stays
 * deleted; one cut short is taken again the next time.
 */
export async function takeCloudBibles(
  readUrl: string,
  { bibles, missing }: CloudBibles,
  stopped: () => boolean,
): Promise<void> {
  const taken = readTaken()
  const selected = selectedAbbreviations()
  for (const { id, name, abbreviation, hash } of missing) {
    if (stopped()) return
    const file = await readGzip<BibleTranslationFixture>(
      readUrl,
      `bibles/${hash}`,
    )
    const before = rowOf(abbreviation)
    if (before !== null) await deleteTranslationInSlices(before)
    await seedBibleTranslationsInSlices(getRawDatabase(), [
      { ...file, id, name, abbreviation },
    ])
    taken[hash] = rowOf(abbreviation) ?? id
    saveTaken(taken)
    select(selected, bibles)
    logger.info(`The church's Bible is here: ${name}`)
  }
  const listed = new Set(bibles.map(({ hash }) => hash))
  const kept = new Set(bibles.map(({ hash }) => taken[hash]))
  for (const [hash, id] of Object.entries(taken)) {
    if (listed.has(hash)) continue
    if (!kept.has(id)) await deleteTranslationInSlices(id)
    delete taken[hash]
    saveTaken(taken)
  }
}
