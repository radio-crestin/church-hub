import { type RefObject, useEffect, useRef, useState } from 'react'

import { type AttachedStream, attachStream, seekableEnd } from './attachStream'

/**
 * Plays an address in the video element. `waiting`: it can't be read yet (a
 * livestream just started) or any more, and is tried again.
 */
export function useStream(
  video: RefObject<HTMLVideoElement | null>,
  hlsUrl: string,
) {
  const [waiting, setWaiting] = useState(false)
  const stream = useRef<AttachedStream | null>(null)

  useEffect(() => {
    const element = video.current
    if (!element) return
    let gone = false
    void attachStream(element, hlsUrl, {
      onWaiting: () => setWaiting(true),
      onReady: () => setWaiting(false),
    }).then((attached) => {
      if (gone) attached.detach()
      else stream.current = attached
    })
    return () => {
      gone = true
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
