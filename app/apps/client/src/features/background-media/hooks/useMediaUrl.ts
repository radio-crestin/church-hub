import { useEffect, useRef, useState } from 'react'

import { useKeptPage } from '~/features/kept-pages'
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

interface LoadedFile {
  url: string
  size: number
  free: () => void
}

/** Past this (a video) a hidden page doesn't keep a file in memory. */
const MAX_BYTES_WHILE_HIDDEN = 10 * 1024 * 1024

const NONE: MediaSource = { src: null, unavailable: null, progress: null }

/**
 * A stored media URL the page can load (resolveMediaUrl). In the phone app
 * and over a tunnel the page can't load the server's address itself (it is
 * not signed in there, the phone refuses plain http, or there is no address
 * at all): the file is fetched (fetchMedia) into a blob URL, from the church
 * PC or from the server in this browser, which reads the church's bucket. A
 * page that no longer shows it stops the download. A picture on a page that is
 * only hidden (features/kept-pages) stays, there when the page is back.
 */
export function useMediaUrl(url: string | null | undefined): MediaSource {
  const resolved = url ? resolveMediaUrl(url) : null
  const fetched = !!url && resolved !== url && !reachedDirectly()
  const [source, setSource] = useState<MediaSource>(NONE)
  const page = useKeptPage()
  const kept = useRef<LoadedFile>(undefined)

  useEffect(() => {
    if (!fetched || !url) return
    let file = kept.current
    kept.current = undefined
    if (file) page?.onLetGo.delete(file.free)
    if (file && file.url !== url) {
      file.free()
      file = undefined
      setSource(NONE)
    }
    const abort = new AbortController()
    if (!file) {
      fetchMedia(url, {
        signal: abort.signal,
        onProgress: (progress) => {
          if (!abort.signal.aborted) setSource({ ...NONE, progress })
        },
      }).then(
        (blob) => {
          if (abort.signal.aborted) return
          const src = URL.createObjectURL(blob)
          const free = () => URL.revokeObjectURL(src)
          file = { url, size: blob.size, free }
          setSource({ ...NONE, src })
        },
        (error: unknown) => {
          if (abort.signal.aborted) return
          logger.warn(`${url} could not be fetched`, error)
          const unavailable =
            error instanceof MediaProblemError ? error.problem : 'offline'
          setSource({ ...NONE, unavailable })
        },
      )
    }
    return () => {
      abort.abort()
      const isHidden = page && !page.isShown && !page.isLetGo
      if (file && isHidden && file.size <= MAX_BYTES_WHILE_HIDDEN) {
        kept.current = file
        page.onLetGo.add(file.free)
        return
      }
      file?.free()
      // Asked for again, it starts anew: never with the last answer.
      setSource(NONE)
    }
  }, [fetched, url, page])

  return fetched ? source : { ...NONE, src: resolved }
}
