import { useCallback, useEffect, useRef, useState } from 'react'

/** How often a moving volume is sent: smooth to hear, light on the network. */
const SEND_EVERY_MS = 50
/** How long the slider waits for the player to report the volume it was left at. */
const ARRIVAL_TIMEOUT_MS = 2000

/**
 * The volume a slider shows: the finger's own while it drags, and until the
 * player reports it back, so it never jumps to an old one on the way; else
 * the player's, whoever set it. The moves are sent a few times a second, each
 * once `send` is done with the one before, the last one always.
 */
export function useHeldVolume(
  volume: number,
  send: (volume: number) => void | Promise<unknown>,
): {
  shown: number
  move: (volume: number) => void
  release: (volume: number) => void
} {
  const [held, setHeld] = useState<{
    volume: number
    released: boolean
  } | null>(null)
  const sender = useRef(send)
  sender.current = send
  const waiting = useRef<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isSending = useRef(false)

  const sendWaiting = useCallback(async () => {
    timer.current = null
    if (waiting.current === null) return
    const next = waiting.current
    waiting.current = null
    isSending.current = true
    try {
      await sender.current(next)
    } finally {
      isSending.current = false
      timer.current = setTimeout(sendWaiting, SEND_EVERY_MS)
    }
  }, [])

  // A slider that goes away mid-drag still sends where it was left.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      if (waiting.current !== null) sender.current(waiting.current)
    },
    [],
  )

  const move = (next: number) => {
    setHeld({ volume: next, released: false })
    waiting.current = next
    if (!timer.current && !isSending.current) sendWaiting()
  }

  const release = (next: number) => {
    setHeld({ volume: next, released: true })
  }

  useEffect(() => {
    if (!held?.released) return
    if (volume === held.volume) {
      setHeld(null)
      return
    }
    const giveUp = setTimeout(() => setHeld(null), ARRIVAL_TIMEOUT_MS)
    return () => clearTimeout(giveUp)
  }, [volume, held])

  return { shown: held?.volume ?? volume, move, release }
}
