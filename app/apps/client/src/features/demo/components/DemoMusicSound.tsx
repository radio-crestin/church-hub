import { useEffect, useRef } from 'react'

import { getAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { usePlayingTime, useServerAudioPlayer } from '~/features/music/hooks'
import { sampleHymnUrl } from '~/features/music/sampleHymns'

/** How far the sound may drift from the player's clock before it seeks. */
const DRIFT_SECONDS = 1.5
const FADE_STEP_MS = 30

/**
 * A moment of silence (a WAV of 1 ms), played on the visitor's first tap, so
 * the browser lets the page play the hymns later (Safari allows sound only
 * from a tap, and the demo's player answers a moment after it). A blob: URL,
 * which the web app's media-src allows, where data: is not.
 */
function silenceUrl(): string {
  const wav = Uint8Array.from(
    atob(
      'UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==',
    ),
    (char) => char.charCodeAt(0),
  )
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
}

/** The demo's music, heard: on the demo only. */
export function DemoMusicSound() {
  return getAppRuntime() === 'demo' ? <DemoMusicAudio /> : null
}

/**
 * The demo's player (demoAudioServer, in its in-page server) keeps the time
 * of the hymn it plays; this plays that hymn's sound in the page, where the
 * player is, at its volume.
 */
function DemoMusicAudio() {
  const { state } = useServerAudioPlayer()
  const playingTime = usePlayingTime()
  const audioRef = useRef<HTMLAudioElement>(null)
  const filename = state.currentTrack?.filename
  const src = filename ? sampleHymnUrl(filename) : null

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const silence = silenceUrl()
    const unlock = () => {
      if (audio.getAttribute('src')) return
      audio.src = silence
      audio.play().catch(() => {
        // Not allowed yet: the next tap tries again.
        if (audio.getAttribute('src') === silence) audio.removeAttribute('src')
      })
    }
    document.addEventListener('pointerdown', unlock, { capture: true })
    document.addEventListener('keydown', unlock, { capture: true })
    return () => {
      document.removeEventListener('pointerdown', unlock, { capture: true })
      document.removeEventListener('keydown', unlock, { capture: true })
      URL.revokeObjectURL(silence)
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!src) {
      audio.pause()
      return
    }
    if (audio.getAttribute('src') !== src) audio.src = src
    if (Math.abs(audio.currentTime - playingTime) > DRIFT_SECONDS) {
      audio.currentTime = playingTime
    }
    const isHeard = state.isPlaying || state.isStopping
    if (isHeard && audio.paused) {
      audio.play().catch((error: unknown) => {
        // biome-ignore lint/suspicious/noConsole: why the demo stays silent
        console.warn('[demo-music] The browser did not play the hymn:', error)
      })
    } else if (!isHeard && !audio.paused) {
      audio.pause()
    }
  }, [src, state.isPlaying, state.isStopping, playingTime])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const volume = Math.min(1, Math.max(0, state.volume / 100))
    audio.volume = volume
    audio.muted = state.isMuted
    if (!state.isStopping) return
    // Fades out as the desktop's player does (tauri/src/audio/fader.rs).
    const startedAt = performance.now()
    const fading = setInterval(() => {
      const passed = (performance.now() - startedAt) / 1000
      const left = Math.max(0, 1 - passed / state.stopFadeSeconds)
      audio.volume = volume * left * left
    }, FADE_STEP_MS)
    return () => clearInterval(fading)
  }, [state.volume, state.isMuted, state.isStopping, state.stopFadeSeconds])

  return <audio ref={audioRef} preload="auto" data-testid="demo-music-sound" />
}
