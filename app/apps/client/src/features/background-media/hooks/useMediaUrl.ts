import { useEffect, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { fetchMedia, type MediaProblem, MediaProblemError } from '../service'
import { reachedDirectly } from '../service/reachedDirectly'
import { resolveMediaUrl } from '../utils/resolveMediaUrl'

const logger = createLogger('app:background-media')

/** A stored media file as the page can show it. */
export interface MediaSource {
  /** The URL to load; null while it is fetched, or when unavailable. */
  src: string | null
  /** Why it can't be shown (a phone away from the church PC); null if it can. */
  unavailable: MediaProblem | null
  /** How much of it has been fetched, 0–1; null when that isn't known. */
  progress: number | null
}

const NONE: MediaSource = { src: null, unavailable: null, progress: null }

/**
 * A stored media URL the page can load (resolveMediaUrl). In the phone app
 * and over a tunnel the page can't load the server's address itself (it is
 * not signed in there, the phone refuses plain http, or there is no address
 * at all): the file is fetched (fetchMedia) into a blob URL, from the church
 * PC or from the server in this browser, which reads the church's bucket. A
 * page that no longer shows it stops the download.
 */
export function useMediaUrl(url: string | null | undefined): MediaSource {
  const resolved = url ? resolveMediaUrl(url) : null
  const fetched = !!url && resolved !== url && !reachedDirectly()
  const [source, setSource] = useState<MediaSource>(NONE)

  useEffect(() => {
    if (!fetched || !url) return
    setSource(NONE)
    let objectUrl: string | null = null
    const abort = new AbortController()
    fetchMedia(url, {
      signal: abort.signal,
      onProgress: (progress) => {
        if (!abort.signal.aborted) setSource({ ...NONE, progress })
      },
    }).then(
      (file) => {
        if (abort.signal.aborted) return
        objectUrl = URL.createObjectURL(file)
        setSource({ ...NONE, src: objectUrl })
      },
      (error: unknown) => {
        if (abort.signal.aborted) return
        logger.warn(`${url} could not be fetched`, error)
        const unavailable =
          error instanceof MediaProblemError ? error.problem : 'offline'
        setSource({ ...NONE, unavailable })
      },
    )
    return () => {
      abort.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      // Asked for again, it starts anew: never with the last answer.
      setSource(NONE)
    }
  }, [fetched, url])

  if (!resolved) return NONE
  return fetched ? source : { ...NONE, src: resolved }
}
