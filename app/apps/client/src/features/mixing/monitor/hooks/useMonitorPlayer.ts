import { useCallback, useEffect, useRef, useState } from 'react'

import { useScreenWakeLock } from './useScreenWakeLock'
import {
  type MonitorPlayer,
  startMonitorPlayer,
} from '../player/startMonitorPlayer'
import type { MonitorPlayerState, MonitorStats } from '../types'

const VOLUME_KEY = 'church-hub:monitor-volume'

type StatsListener = (stats: MonitorStats | null) => void

function savedVolume(): number {
  const saved = Number(localStorage.getItem(VOLUME_KEY))
  return Number.isFinite(saved) && saved > 0 && saved <= 1 ? saved : 0.8
}

/**
 * One mix playing on this device at a time: listen (from a tap), stop,
 * resume after the device suspended it (from a tap), the volume (kept on
 * this device). `listening`: the mix while connecting, playing or
 * reconnecting. The stats come twice a second to whoever subscribes, so
 * only what shows them re-renders. The screen stays on while listening;
 * leaving the page stops it.
 */
export function useMonitorPlayer() {
  const [state, setState] = useState<MonitorPlayerState>({ kind: 'idle' })
  const [suspended, setSuspended] = useState(false)
  const [volume, setVolumeState] = useState(savedVolume)
  const player = useRef<MonitorPlayer | null>(null)
  const statsListeners = useRef(new Set<StatsListener>())

  const listening =
    state.kind === 'connecting' ||
    state.kind === 'playing' ||
    state.kind === 'reconnecting'
      ? state.mixKey
      : null
  useScreenWakeLock(listening !== null)

  const emitStats = useCallback((stats: MonitorStats | null) => {
    for (const listener of statsListeners.current) listener(stats)
  }, [])

  const subscribeStats = useCallback((listener: StatsListener) => {
    statsListeners.current.add(listener)
    return () => {
      statsListeners.current.delete(listener)
    }
  }, [])

  const end = useCallback(
    (next: MonitorPlayerState) => {
      player.current?.stop()
      player.current = null
      emitStats(null)
      setSuspended(false)
      setState(next)
    },
    [emitStats],
  )

  const stop = useCallback(() => end({ kind: 'idle' }), [end])

  const listen = useCallback(
    (mixKey: string) => {
      end({ kind: 'connecting', mixKey })
      player.current = startMonitorPlayer(mixKey, volume, {
        onPlaying: ({ label, channels }) =>
          setState({ kind: 'playing', mixKey, label, channels }),
        onReconnecting: (code) => {
          emitStats(null)
          setState({ kind: 'reconnecting', mixKey, code })
        },
        onRunning: (running) => setSuspended(!running),
        onStats: emitStats,
        onError: (code) => end({ kind: 'error', mixKey, code }),
      })
    },
    [volume, end, emitStats],
  )

  const resume = useCallback(() => player.current?.resume(), [])

  const setVolume = useCallback((next: number) => {
    setVolumeState(next)
    localStorage.setItem(VOLUME_KEY, String(next))
    player.current?.setVolume(next)
  }, [])

  useEffect(() => () => player.current?.stop(), [])

  return {
    state,
    listening,
    suspended,
    volume,
    listen,
    stop,
    resume,
    setVolume,
    subscribeStats,
  }
}

export type MonitorPlayerControls = ReturnType<typeof useMonitorPlayer>
