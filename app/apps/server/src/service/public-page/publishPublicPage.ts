import { getPublicAccess, getPublicShareId } from './publicAccessStore'
import { readPublicPrograms } from './readPublicPrograms'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'
import { getShare } from '../song-sources/shares/shareStore'
import { readChurchProfile } from '../sync/cloud/church-profile/readChurchProfile'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import {
  serviceError,
  syncServiceRequest,
} from '../sync/cloud/syncServiceRequest'

const logger = createLogger('public-page')

/** The last publish: when it went out, and what (to skip sending it again). */
const last = {
  payload: null as string | null,
  publishedAt: null as number | null,
  error: null as string | null,
}

let queue: Promise<void> = Promise.resolve()

export function getLastPublish() {
  return { publishedAt: last.publishedAt, error: last.error }
}

/**
 * What the page shows now: the public songs' share, once uploaded (the
 * service knows it is this church's from its first upload), and the chosen
 * programs.
 */
function readContent() {
  const access = getPublicAccess()
  const shareId = getPublicShareId()
  const share = access.songs && shareId ? getShare(shareId) : null
  const uploaded = share?.lastSyncedAt ? share : null
  return {
    sources: uploaded
      ? [{ sourceId: uploaded.sourceId, name: uploaded.name }]
      : [],
    programs: readPublicPrograms(access.programIds),
  }
}

async function publish(force: boolean): Promise<void> {
  const identity = await getCloudIdentity()
  if (!identity || !readChurchProfile(identity)) return
  const content = readContent()
  const payload = JSON.stringify(content)
  if (!force && payload === last.payload) return
  try {
    const response = await syncServiceRequest(
      { serviceUrl: identity.serviceUrl, identity },
      'PUT',
      '/public-page',
      content,
    )
    if (response.status !== 200) throw serviceError(response)
    Object.assign(last, { payload, publishedAt: Date.now(), error: null })
  } catch (error) {
    last.error = toErrorMessage(error)
    logger.warning(`Publishing the church's page failed: ${last.error}`)
  }
}

/**
 * Sends what the church's page shows (the Public user's songs share and
 * programs) to the sync service, once the church is on Church Hub Cloud
 * and named. Unchanged content is not sent again unless `force`; one
 * publish at a time. A failure is kept for the Public user's card and
 * retried on the next round.
 */
export function publishPublicPage({ force = false } = {}): Promise<void> {
  queue = queue.then(() => publish(force))
  return queue
}
