import { useCallback, useEffect, useRef, useState } from 'react'

import {
  type MonitorPlayer,
  startMonitorPlayer,
} from '../player/startMonitorPlayer'
import type { MonitorPlayerState, MonitorStats } from '../types'

const VOLUME_KEY = 'church-hub:monitor-volume'

function savedVolume(): number {
  const saved = Number(localStorage.getItem(VOLUME_KEY))
  return Number.isFinite(saved) && saved > 0 && saved <= 1 ? saved : 0.8
}

/**
 * One mix playing on this device at a time: listen (from a tap), stop, the
 * volume (kept on this device) and what the player reports. The screen
 * stays on while it plays; leaving the page stops it.
 */
export function useMonitorPlayer(audioDevice?: string) {
  const [state, setState] = useState<MonitorPlayerState>({ kind: 'idle' })
  const [stats, setStats] = useState<MonitorStats | null>(null)
  const [volume, setVolumeState] = useState(savedVolume)
  const player = useRef<MonitorPlayer | null>(null)
  const wakeLock = useRef<WakeLockSentinel | null>(null)

  const releaseWakeLock = useCallback(() => {
    void wakeLock.current?.release()
    wakeLock.current = null
  }, [])

  const stop = useCallback(() => {
    player.current?.stop()
    player.current = null
    releaseWakeLock()
    setStats(null)
    setState({ kind: 'idle' })
  }, [releaseWakeLock])

  const listen = useCallback(
    (mixKey: string) => {
      player.current?.stop()
      setStats(null)
      setState({ kind: 'connecting', mixKey })
      player.current = startMonitorPlayer(
        mixKey,
        volume,
        {
          onPlaying: ({ label, channels }) => {
            setState({ kind: 'playing', mixKey, label, channels })
            navigator.wakeLock
              ?.request('screen')
              .then((lock) => {
                wakeLock.current = lock
              })
              .catch(() => undefined)
          },
          onStats: setStats,
          onError: (message) => {
            player.current = null
            releaseWakeLock()
            setStats(null)
            setState({ kind: 'error', mixKey, message })
          },
        },
        audioDevice,
      )
    },
    [volume, releaseWakeLock, audioDevice],
  )

  const setVolume = useCallback((next: number) => {
    setVolumeState(next)
    localStorage.setItem(VOLUME_KEY, String(next))
    player.current?.setVolume(next)
  }, [])

  useEffect(
    () => () => {
      player.current?.stop()
      void wakeLock.current?.release()
    },
    [],
  )

  return { state, stats, volume, listen, stop, setVolume }
}
