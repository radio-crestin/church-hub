import { Play } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { canShowFullscreen, toggleFullscreen } from './fullscreenVideo'
import { type PlayerActions, PlayerControls } from './PlayerControls'
import { useCaptions } from './useCaptions'
import { useControlsShown } from './useControlsShown'
import { usePlayback } from './usePlayback'
import { usePlayerKeys } from './usePlayerKeys'
import { useStream } from './useStream'
import type { PublicVideo } from '../types'

interface VideoPlayerProps {
  video: PublicVideo
  /** A livestream starts by itself, where the browser lets it play with sound. */
  autoPlayLive?: boolean
  /** Shown over the top with the controls: an embed's title. */
  overlay?: ReactNode
  className?: string
}

/**
 * Church Hub's video player: the livestream as it happens, back to its
 * start, and its recording afterwards, with the subtitles of what the
 * church's screens showed. Nothing plays before a press, but for a
 * livestream with `autoPlayLive`.
 */
export function VideoPlayer({
  video,
  autoPlayLive = false,
  overlay,
  className = '',
}: VideoPlayerProps) {
  const { t } = useTranslation('videos')
  const player = useRef<HTMLDivElement>(null)
  const element = useRef<HTMLVideoElement>(null)
  const isLive = video.endedAt === null
  // The badge goes when the livestream ends; the video plays on.
  const startsAlone = useRef(autoPlayLive && isLive)

  const { waiting, goLive } = useStream(element, video.hlsUrl)
  const playback = usePlayback(element)
  const captions = useCaptions(element)
  const [captionsOn, setCaptionsOn] = useState(true)
  const [started, setStarted] = useState(false)
  const controls = useControlsShown(!playback.playing)

  const play = () => {
    setStarted(true)
    element.current?.play().catch((error: unknown) => {
      // Refused without a press: the big button stays for one.
      if (error instanceof DOMException && error.name === 'NotAllowedError')
        setStarted(false)
    })
  }
  useEffect(() => {
    if (startsAlone.current) play()
  }, [])

  const actions: PlayerActions = {
    togglePlay: () => (playback.playing ? element.current?.pause() : play()),
    seek: (time) => {
      if (element.current)
        element.current.currentTime = Math.min(Math.max(0, time), playback.end)
    },
    goLive: () => {
      goLive()
      play()
    },
    setMuted: (muted) => {
      if (!element.current) return
      element.current.muted = muted
      if (!muted && element.current.volume === 0) element.current.volume = 1
    },
    setVolume: (volume) => {
      if (!element.current) return
      element.current.volume = volume
      element.current.muted = volume === 0
    },
    toggleCaptions: () => setCaptionsOn((on) => !on),
    toggleFullscreen: () =>
      void toggleFullscreen(player.current, element.current),
  }
  const onKeyDown = usePlayerKeys(playback, actions)

  const showsBar = started && controls.shown
  const message = waiting
    ? t(isLive ? 'player.starting' : 'player.unavailable')
    : started && playback.buffering
      ? t('player.loading')
      : null

  return (
    <div
      ref={player}
      role="group"
      aria-label={t('player.label', { title: video.title })}
      data-testid="video-player"
      data-playing={playback.playing}
      onKeyDown={(event) => {
        controls.show()
        onKeyDown(event)
      }}
      onPointerMove={controls.show}
      // A finger's tap moves nothing. They come with its click, its last
      // event, so it never presses the button that appears under it.
      onClick={controls.show}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') controls.hide()
      }}
      onFocus={controls.show}
      className={`@container relative isolate overflow-hidden bg-slide ${started && !controls.shown ? 'cursor-none' : ''} ${className}`}
    >
      <video
        ref={element}
        poster={video.posterUrl ?? undefined}
        playsInline
        preload="none"
        className="absolute inset-0 h-full w-full"
        onPointerUp={(event) => {
          // A mouse plays and pauses; a finger only brings the controls.
          if (event.pointerType === 'mouse') actions.togglePlay()
        }}
      />
      {captionsOn && captions.text && (
        <p
          data-testid="player-captions-text"
          className={`pointer-events-none absolute inset-x-4 whitespace-pre-line text-center text-[clamp(14px,3.2cqw,34px)] font-semibold leading-snug text-white [text-shadow:0_1px_8px_rgba(0,0,0,.9)] ${showsBar ? 'bottom-24' : 'bottom-6'}`}
        >
          {captions.text}
        </p>
      )}
      {message && (
        <p
          role="status"
          data-testid="player-message"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-black/75 px-3 py-1.5 text-center text-sm text-white"
        >
          {message}
        </p>
      )}
      {!started && !message && (
        <button
          type="button"
          onClick={play}
          aria-label={t('player.playTitle', { title: video.title })}
          // It covers the whole picture: a hint under it would be far off.
          data-tooltip=""
          data-testid="player-start"
          className="absolute inset-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-black/75 text-white">
            <Play size={28} strokeWidth={1.5} fill="currentColor" aria-hidden />
          </span>
        </button>
      )}
      {overlay && (!started || showsBar) && (
        <div className="absolute inset-x-0 top-0">{overlay}</div>
      )}
      {showsBar && (
        <div
          className="absolute inset-x-0 bottom-0"
          onPointerDown={controls.hold}
        >
          <PlayerControls
            playback={playback}
            isLive={isLive}
            captionsOn={captions.available ? captionsOn : null}
            offersFullscreen={canShowFullscreen(element.current)}
            actions={actions}
          />
        </div>
      )}
    </div>
  )
}
