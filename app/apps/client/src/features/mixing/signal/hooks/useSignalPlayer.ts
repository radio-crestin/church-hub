import { useCallback, useEffect, useRef, useState } from 'react'

import { signalPageUrl } from '../service/signalPageUrl'

type Source = 'signal' | 'own-file'

interface Playing {
  source: Source
  fileName?: string
}

/** iOS: web audio is muted in silent mode unless the page asks for playback. */
function askForPlayback() {
  const session = (navigator as { audioSession?: { type: string } })
    .audioSession
  if (session) session.type = 'playback'
}

/**
 * Plays the session's signal (or a file from this phone) in a loop with Web
 * Audio, so it can't be paused by the browser's own controls. `version`
 * changes when the computer changes the signal: it is fetched again.
 */
export function useSignalPlayer(id: string, version: string) {
  const context = useRef<AudioContext | null>(null)
  const node = useRef<AudioBufferSourceNode | null>(null)
  const signal = useRef<{ version: string; buffer: AudioBuffer } | null>(null)
  const own = useRef<{ name: string; buffer: AudioBuffer } | null>(null)
  const [playing, setPlaying] = useState<Playing | null>(null)
  const [loading, setLoading] = useState(false)
  const [ownName, setOwnName] = useState<string | null>(null)

  const audio = () => {
    context.current ??= new AudioContext()
    return context.current
  }

  const stop = useCallback(() => {
    node.current?.stop()
    node.current?.disconnect()
    node.current = null
    setPlaying(null)
  }, [])

  const start = useCallback((buffer: AudioBuffer, now: Playing) => {
    const ctx = audio()
    node.current?.stop()
    const player = ctx.createBufferSource()
    player.buffer = buffer
    player.loop = true
    player.connect(ctx.destination)
    player.start()
    node.current = player
    setPlaying(now)
  }, [])

  /** Plays the test signal; resolves once it sounds. */
  const playSignal = useCallback(async (): Promise<Playing> => {
    askForPlayback()
    const ctx = audio()
    await ctx.resume()
    if (signal.current?.version !== version) {
      setLoading(true)
      try {
        const bytes = await (
          await fetch(signalPageUrl(id, '/audio.wav'), { cache: 'no-store' })
        ).arrayBuffer()
        signal.current = { version, buffer: await ctx.decodeAudioData(bytes) }
      } finally {
        setLoading(false)
      }
    }
    const now: Playing = { source: 'signal' }
    start(signal.current.buffer, now)
    return now
  }, [id, version, start])

  /** Plays a file the user picked on this phone; throws when it can't decode it. */
  const playFile = useCallback(
    async (file: File) => {
      askForPlayback()
      const ctx = audio()
      await ctx.resume()
      own.current = {
        name: file.name,
        buffer: await ctx.decodeAudioData(await file.arrayBuffer()),
      }
      setOwnName(file.name)
      start(own.current.buffer, { source: 'own-file', fileName: file.name })
    },
    [start],
  )

  /** Plays the chosen file again, or the signal when none is chosen; resolves with what it plays. */
  const play = useCallback(async (): Promise<Playing> => {
    if (!own.current) return playSignal()
    askForPlayback()
    await audio().resume()
    const now: Playing = { source: 'own-file', fileName: own.current.name }
    start(own.current.buffer, now)
    return now
  }, [playSignal, start])

  const backToSignal = useCallback(() => {
    own.current = null
    setOwnName(null)
  }, [])

  useEffect(
    () => () => {
      node.current?.stop()
      void context.current?.close()
    },
    [],
  )

  return { playing, loading, ownName, play, playFile, backToSignal, stop }
}
