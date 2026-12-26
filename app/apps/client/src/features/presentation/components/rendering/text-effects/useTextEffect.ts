import { type RefObject, useMemo, useRef } from 'react'

import { type PlayingEffect, playTextEffect } from './playTextEffect'
import type { TextEffectType } from '../../../types'

/** How a text comes in: an effect, and how long until all of it shows. */
export interface TextEntrance {
  type: TextEffectType
  durationMs: number
  /** The slide before it is still leaving: it clears before the text starts */
  replacing: boolean
}

/** The old slide's words thin out for this long before the new ones start. */
const CLEARING_MS = 140
/** …but never for more than this part of the whole. */
const CLEARING_PART = 0.2

/** Plays text effects on one text, one at a time. */
export function useTextEffect(text: RefObject<HTMLElement | null>) {
  const playing = useRef<PlayingEffect | null>(null)
  return useMemo(() => {
    /** Ends the effect under way: its whole text shows at once. */
    const settle = () => {
      playing.current?.settle()
      playing.current = null
    }
    /** Brings `entering` in; the animation of each of its lines or words. */
    const play = (
      entering: HTMLElement[],
      { type, durationMs, replacing }: TextEntrance,
    ): Map<HTMLElement, Animation> => {
      settle()
      if (!text.current || durationMs <= 0) return new Map()
      playing.current = playTextEffect({
        text: text.current,
        entering,
        type,
        durationMs,
        waitMs: replacing
          ? Math.min(CLEARING_MS, durationMs * CLEARING_PART)
          : 0,
      })
      return playing.current?.animations ?? new Map()
    }
    const isPlaying = () => playing.current?.isPlaying() ?? false
    return { play, settle, isPlaying }
  }, [text])
}
