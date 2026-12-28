import { type RefObject, useEffect, useRef, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { type AttachedStream, attachStream, seekableEnd } from './attachStream'

const logger = createLogger('church-videos:player')

/**
 * Plays an address in the video element. `waiting`: it can't be read yet (a
 * livestream just started) or any more, and is tried again. A video that
 * plays goes on at its next address, when the church corrects it meanwhile.
 */
export function useStream(
  video: RefObject<HTMLVideoElement | null>,
  hlsUrl: string,
) {
  const [waiting, setWaiting] = useState(false)
  const stream = useRef<AttachedStream | null>(null)
  const goesOn = useRef(false)

  useEffect(() => {
    const element = video.current
    if (!element) return
    let gone = false
    void attachStream(element, hlsUrl, {
      onWaiting: () => setWaiting(true),
      onReady: () => setWaiting(false),
    }).then((attached) => {
      if (gone) return attached.detach()
      stream.current = attached
      if (!goesOn.current) return
      goesOn.current = false
      element.play().catch((error: unknown) => {
        logger.debug('The video did not go on at its new address', error)
      })
    })
    return () => {
      gone = true
      goesOn.current ||= !element.paused
      stream.current?.detach()
      stream.current = null
    }
  }, [video, hlsUrl])

  const goLive = () => {
    const element = video.current
    if (!element) return
    element.currentTime = stream.current?.livePosition() ?? seekableEnd(element)
  }
  return { waiting, goLive }
}
