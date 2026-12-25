import { type RefObject, useEffect, useState } from 'react'

/** The words of a cue, without WebVTT's own marks. */
const textOf = (cue: TextTrackCue) =>
  (cue as VTTCue).getCueAsHTML().textContent ?? ''

const isSubtitles = ({ kind }: TextTrack) =>
  kind === 'subtitles' || kind === 'captions'

/**
 * The stream's subtitles (the words on the church's screens): whether it
 * has any, and the ones for this moment. The player draws them itself, over
 * its controls, so the browser is told to read them and show nothing.
 */
export function useCaptions(video: RefObject<HTMLVideoElement | null>) {
  const [captions, setCaptions] = useState({ available: false, text: '' })
  useEffect(() => {
    const tracks = video.current?.textTracks
    if (!tracks) return
    let current: TextTrack | null = null

    const showCues = () => {
      const text = [...(current?.activeCues ?? [])].map(textOf).join('\n')
      setCaptions({ available: current !== null, text })
    }
    const follow = () => {
      const track = [...tracks].find(isSubtitles) ?? null
      if (track && track.mode !== 'hidden') track.mode = 'hidden'
      if (track === current) return
      current?.removeEventListener('cuechange', showCues)
      track?.addEventListener('cuechange', showCues)
      current = track
      showCues()
    }
    const events = ['addtrack', 'removetrack', 'change'] as const
    for (const event of events) tracks.addEventListener(event, follow)
    follow()
    return () => {
      for (const event of events) tracks.removeEventListener(event, follow)
      current?.removeEventListener('cuechange', showCues)
    }
  }, [video])
  return captions
}
