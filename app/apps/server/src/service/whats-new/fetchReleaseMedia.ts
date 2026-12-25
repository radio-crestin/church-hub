import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'

const logger = createLogger('whats-new')

/** The files a release carries for the "What's new" window. */
const CONTENT_TYPES = new Map([
  ['whats-new-en.mp4', 'video/mp4'],
  ['whats-new-ro.mp4', 'video/mp4'],
  ['whats-new-en.jpg', 'image/jpeg'],
  ['whats-new-ro.jpg', 'image/jpeg'],
])
const VERSION = /^\d+\.\d+\.\d+$/

/** How long GitHub may take to start answering. */
const ANSWER_TIMEOUT_MS = 15_000

/**
 * Where a release's files are downloaded: Church Hub's GitHub releases, or
 * CHURCH_HUB_RELEASE_DOWNLOADS_URL when it is set (a fork's own, or the e2e
 * suite's stand-in).
 */
function releaseDownloadsUrl(): string {
  return (
    process.env.CHURCH_HUB_RELEASE_DOWNLOADS_URL ||
    'https://github.com/radio-crestin/church-hub/releases/download'
  ).replace(/\/+$/, '')
}

const refusal = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

/**
 * A version's "What's new" video or its picture, passed on from its GitHub
 * release as it arrives, never kept. GitHub offers its files only as
 * downloads of no type, from a host the app's window may not play from.
 */
export async function fetchReleaseMedia(
  version: string,
  file: string,
  req: Request,
): Promise<Response> {
  const contentType = CONTENT_TYPES.get(file)
  if (!contentType || !VERSION.test(version)) return refusal(404, 'Not found')

  const range = req.headers.get('Range')
  const answered = new AbortController()
  const timeout = setTimeout(() => answered.abort(), ANSWER_TIMEOUT_MS)
  let upstream: Response
  try {
    upstream = await fetch(`${releaseDownloadsUrl()}/v${version}/${file}`, {
      method: req.method,
      headers: range ? { Range: range } : {},
      // The page went, or GitHub never answered.
      signal: AbortSignal.any([req.signal, answered.signal]),
    })
  } catch (error) {
    logger.info(`${file} of v${version} not reached: ${toErrorMessage(error)}`)
    return refusal(502, 'The release could not be reached')
  } finally {
    clearTimeout(timeout)
  }
  if (!upstream.ok && upstream.status !== 416) {
    void upstream.body?.cancel()
    if (upstream.status === 404) return refusal(404, 'Not in this release')
    logger.warning(`${file} of v${version}: HTTP ${upstream.status}`)
    return refusal(502, `The release answered ${upstream.status}`)
  }

  const headers = new Headers({
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
  })
  for (const name of ['Content-Length', 'Content-Range']) {
    const value = upstream.headers.get(name)
    if (value) headers.set(name, value)
  }
  return new Response(upstream.body, { status: upstream.status, headers })
}
