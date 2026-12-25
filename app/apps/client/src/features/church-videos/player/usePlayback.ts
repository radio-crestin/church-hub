import { type RefObject, useEffect, useState } from 'react'

import { seekableEnd } from './attachStream'

/** What the video does now. */
export interface Playback {
  playing: boolean
  /** It wants to play and waits for data. */
  buffering: boolean
  ended: boolean
  muted: boolean
  volume: number
  /** Seconds. */
  time: number
  /** The end of what can be played: the video's length once it is over. */
  end: number
}

const NOTHING_YET: Playback = {
  playing: false,
  buffering: false,
  ended: false,
  muted: false,
  volume: 1,
  time: 0,
  end: 0,
}

const EVENTS = [
  'play',
  'playing',
  'pause',
  'waiting',
  'seeking',
  'seeked',
  'ended',
  'timeupdate',
  'durationchange',
  'progress',
  'volumechange',
  'loadedmetadata',
  'emptied',
] as const

const read = (video: HTMLVideoElement): Playback => ({
  playing: !video.paused && !video.ended,
  buffering:
    !video.paused &&
    !video.ended &&
    video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA,
  ended: video.ended,
  muted: video.muted || video.volume === 0,
  volume: video.volume,
  time: video.currentTime,
  end: seekableEnd(video),
})

/** The video element's state, for the controls drawn over it. */
export function usePlayback(video: RefObject<HTMLVideoElement | null>) {
  const [playback, setPlayback] = useState(NOTHING_YET)
  useEffect(() => {
    const element = video.current
    if (!element) return
    const update = () => setPlayback(read(element))
    for (const event of EVENTS) element.addEventListener(event, update)
    update()
    return () => {
      for (const event of EVENTS) element.removeEventListener(event, update)
    }
  }, [video])
  return playback
}
