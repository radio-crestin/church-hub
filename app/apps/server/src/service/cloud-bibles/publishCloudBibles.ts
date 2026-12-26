import { createHash } from 'node:crypto'

import { buildBibleFile } from './buildBibleFile'
import { type LocalBible, listLocalBibles } from './listLocalBibles'
import type { CloudBible } from './types'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'
import {
  isServiceUnreachable,
  markReachable,
  markUnreachable,
} from '../backend'
import { getSetting, upsertSetting } from '../settings'
import {
  type CloudIdentity,
  getCloudIdentity,
} from '../sync/cloud/cloudIdentityStore'
import {
  serviceError,
  syncServiceRequest,
} from '../sync/cloud/syncServiceRequest'

const logger = createLogger('cloud-bibles')

/** What the service takes (its parseBibles). */
const MAX_BIBLES = 60
const MAX_BIBLE_BYTES = 8 * 1024 * 1024

/** What this PC published last (app_settings, not synced). */
const PUBLISHED_KEY = 'cloud_bibles_published'

interface Published {
  /** The church and its path (hashed: the path is a secret), as they were. */
  church: string
  /** The stamps of every translation the PC had, in order. */
  stamps: string[]
  /** Those listed (not one too large), each with the stamp it had. */
  bibles: (CloudBible & { stamp: string })[]
}

/** Services from before Bibles were kept: not asked again until a restart. */
const keepNone = new Set<string>()

let running: Promise<void> | null = null

const sha256 = (data: string | Uint8Array) =>
  createHash('sha256').update(data).digest('hex')

function lastPublished(church: string): Published {
  const saved = getSetting('app_settings', PUBLISHED_KEY)
  const published = saved && (JSON.parse(saved.value) as Published)
  if (published?.church === church) return published
  return { church, stamps: [], bibles: [] }
}

async function publish(
  identity: CloudIdentity,
  bibles: CloudBible[],
): Promise<string[]> {
  const response = await syncServiceRequest<{ missing: string[] }>(
    { serviceUrl: identity.serviceUrl, identity },
    'POST',
    '/bibles',
    { bibles },
  )
  if (response.status === 200) return response.body.missing
  if (response.status === 404 && !response.body.code) {
    keepNone.add(identity.serviceUrl)
    logger.info('The sync service keeps no Bibles yet')
    return []
  }
  throw serviceError(response)
}

async function upload(
  identity: CloudIdentity,
  { id, hash, name }: CloudBible,
): Promise<void> {
  const file = await buildBibleFile(id)
  // Changed since it was listed: the next run lists it as it is.
  if (!file || sha256(file) !== hash) return
  const response = await syncServiceRequest(
    { serviceUrl: identity.serviceUrl, identity },
    'PUT',
    `/bibles/${hash}`,
    file,
  )
  if (response.status !== 204) throw serviceError(response)
  logger.info(`Bible stored for the church's devices: ${name}`)
}

/** The translation as the cloud lists it; null when it is too large, or gone. */
async function describe({ stamp, ...bible }: LocalBible) {
  const file = await buildBibleFile(bible.id)
  if (!file || file.length > MAX_BIBLE_BYTES) {
    logger.warning(`Bible kept on this PC only: ${bible.name}`)
    return null
  }
  return { ...bible, stamp, hash: sha256(file), size: file.length }
}

async function run(): Promise<void> {
  const identity = await getCloudIdentity()
  if (!identity || keepNone.has(identity.serviceUrl)) return
  const church = sha256(`${identity.churchId} ${identity.readUrl}`)
  const last = lastPublished(church)
  const local = listLocalBibles().slice(0, MAX_BIBLES)
  const stamps = local.map(({ stamp }) => stamp)
  if (stamps.join() === last.stamps.join()) return

  const bibles: Published['bibles'] = []
  for (const bible of local) {
    const known = last.bibles.find(({ stamp }) => stamp === bible.stamp)
    const described = known ?? (await describe(bible))
    if (described) bibles.push(described)
  }
  const entries = bibles.map(({ stamp: _stamp, ...bible }) => bible)
  const missing = new Set(await publish(identity, entries))
  for (const bible of entries) {
    if (missing.has(bible.hash)) await upload(identity, bible)
  }
  if (missing.size > 0) await publish(identity, entries)
  if (keepNone.has(identity.serviceUrl)) return
  await saveInBackground(() =>
    upsertSetting('app_settings', {
      key: PUBLISHED_KEY,
      value: JSON.stringify({ church, stamps, bibles } satisfies Published),
    }),
  )
}

/**
 * Keeps this PC's Bible translations in the church's cloud storage, for its
 * phones and browsers to read with the PC off. After each cloud sync;
 * nothing is read or sent while they are the ones published last.
 */
export function publishCloudBibles(): Promise<void> {
  running ??= run()
    .then(() => markReachable('sync:bibles'))
    .catch((error) => {
      // Tried again after the next cycle: an outage is logged once.
      if (isServiceUnreachable(error)) markUnreachable('sync:bibles', error)
      else logger.error(`Bibles not published: ${toErrorMessage(error)}`)
    })
    .finally(() => {
      running = null
    })
  return running
}
