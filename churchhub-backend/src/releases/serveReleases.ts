import type { Context } from 'hono'
import { LIVE, RELEASE_FILE } from '../cdn/cdnCacheControl'
import { emptyAnswer, PUBLIC_HEADERS, proxyBucketObject } from '../cdn/proxyBucketObject'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'
import { findReleaseFile } from './findReleaseFile'
import { isReleaseFilePath } from './isReleaseFilePath'
import { readReleaseState } from './readReleaseState'
import { releaseContentType } from './releaseContentType'
import { releaseFilePath } from './releaseFilePath'
import { releaseIndex, releaseNotes } from './releaseIndex'
import { RELEASE_FILES_PREFIX } from './types'
import { updaterAnswer } from './updaterAnswer'

const NAMED_FILE = /^([a-z0-9.-]+)\/([A-Za-z0-9][A-Za-z0-9._-]*)$/

/**
 * GET|HEAD /cdn/releases/<path>: the app's releases and song sources, from
 * the hub's own copies (src/node/releases). It only reads: no request makes
 * the hub fetch anything from GitHub.
 *
 *   files/<sha256>/<name>   a file, by its content: cached for a year
 *   latest.json             what the in-app updater asks
 *   index.json, notes.json  the versions: their files, their notes
 *   latest/<name>, v0.1.119/<name>, song-sources/<name>
 *                           fixed addresses: a redirect to the file they
 *                           stand for now, checked every few seconds
 */
export async function serveReleases(
  c: Context<{ Bindings: Bindings }>,
  path: string
): Promise<Response> {
  if (path.startsWith('files/')) {
    const file = path.slice('files/'.length)
    if (!isReleaseFilePath(file)) return emptyAnswer(404)
    return proxyBucketObject(c, `${RELEASE_FILES_PREFIX}${file}`, {
      cacheControl: RELEASE_FILE,
      contentType: releaseContentType(file),
      signed: true,
    })
  }

  let known: Awaited<ReturnType<typeof readReleaseState>>
  try {
    known = await readReleaseState(c.env)
  } catch (error) {
    console.error('[releases] record not read:', (error as Error).message)
    return emptyAnswer(502)
  }
  const { state, etag } = known
  if (!state) return emptyAnswer(404)

  const json = (body: unknown) => {
    const headers = { ...PUBLIC_HEADERS, 'Cache-Control': LIVE, ETag: etag }
    if (etag && c.req.header('If-None-Match')?.replace(/^W\//, '') === etag) {
      return c.body(null, 304, headers)
    }
    return c.json(body as object, 200, headers)
  }
  if (path === 'index.json') return json(releaseIndex(state))
  if (path === 'notes.json') return json(releaseNotes(state))
  if (path === 'latest.json') {
    const { origin } = new URL(publicBaseUrl(c.env, c.req.url))
    const answer = updaterAnswer(state, `${origin}/cdn/${RELEASE_FILES_PREFIX.slice(0, -1)}`)
    return answer ? json(answer) : emptyAnswer(404)
  }

  const [, folder, name] = path.match(NAMED_FILE) ?? []
  const file = folder && name ? findReleaseFile(state, folder, name) : null
  if (!file) return emptyAnswer(404)
  return c.body(null, 302, {
    ...PUBLIC_HEADERS,
    'Cache-Control': LIVE,
    // Relative, so it holds on every base the hub answers on.
    Location: `../files/${releaseFilePath(file)}`,
  })
}
