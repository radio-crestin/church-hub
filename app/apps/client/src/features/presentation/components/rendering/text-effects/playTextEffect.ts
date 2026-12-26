import { createOverlay } from './createOverlay'
import { cutIntoUnits } from './cutIntoUnits'
import { drawBeam } from './drawBeam'
import { drawUnits } from './drawUnits'
import { effectTimes } from './effectTimes'
import { overlayFrame } from './overlayFrame'
import { spanWhole } from './spanWhole'
import { TEXT_EFFECTS } from './textEffects'
import { unitPlaces } from './unitPlaces'
import type { TextEffectType } from '../../../types'

interface TextEffectOptions {
  /** The text's box, laid out at its final size */
  text: HTMLElement
  /** The lines, or single words, coming in */
  entering: HTMLElement[]
  type: TextEffectType
  /** Until the whole text shows, `waitMs` included */
  durationMs: number
  /** Before anything shows, while the old slide clears */
  waitMs: number
}

export interface PlayingEffect {
  /** The animation of each line or word (its first letter's), by element */
  animations: Map<HTMLElement, Animation>
  isPlaying: () => boolean
  /** Ends it at once: the whole text shows */
  settle: () => void
}

/** What an effect may move: the browser's compositor draws these by itself. */
const COMPOSITED = ['opacity', 'transform'] as const

/** A blurred copy: seen first, gone by the time its unit is sharp. */
const OUT_OF_FOCUS = [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }]

/** Holds an element at one opacity for `ms`, then lets go of it. */
const holdOpacity = (element: HTMLElement, opacity: number, ms: number) =>
  element.animate([{ opacity }, { opacity }], ms)

/**
 * Brings lines or words in with a text effect. Everything runs on the Web
 * Animations API and touches only what the compositor draws by itself, so no
 * frame waits for the page's own work. Without its animations the page shows
 * the plain text, so however an effect ends (finished, settled, or its layer
 * gone) no word can stay hidden, blurred or out of place. Null when there is
 * nothing to bring in.
 */
export function playTextEffect({
  text,
  entering,
  type,
  durationMs,
  waitMs,
}: TextEffectOptions): PlayingEffect | null {
  const effect = TEXT_EFFECTS[type]
  const units = cutIntoUnits(entering, effect.unit)
  if (units.length === 0) return null
  const frame = overlayFrame(text)
  const places = unitPlaces(
    units.map(({ rect }) => rect),
    frame.fontSize * frame.scale,
  )
  const { elements, blurred, replaced, apart } = drawUnits(units, effect, frame)
  // Everything is measured: only writes from here on

  const { unitMs, spreadMs } = effectTimes(
    units.length,
    durationMs - waitMs,
    effect.share,
  )
  const totalMs = waitMs + spreadMs + unitMs
  const overlay = createOverlay(text)
  overlay.append(...apart)
  // Words may come in from outside the text's box
  const box = text.parentElement as HTMLElement
  const { overflow } = box.style
  box.style.overflow = 'visible'

  const started: Animation[] = []
  const animations = new Map<HTMLElement, Animation>()
  elements.forEach((element, index) => {
    const place = places[index]
    const frames = effect.frames(place)
    // Its own GPU layer until the whole effect ends: let go of one by one,
    // each would have the text under it drawn again
    element.style.willChange = COMPOSITED.filter(
      (property) => property in frames[0],
    ).join(', ')
    element.style.transformOrigin = effect.origin ?? ''
    const startMs =
      waitMs + (effect.startsAt?.(place) ?? place.order) * spreadMs
    const time = { startMs, unitMs, totalMs }
    const animation = element.animate(
      spanWhole(frames, effect.easing, time),
      totalMs,
    )
    started.push(animation)
    const copy = blurred[index]
    if (copy) {
      copy.style.opacity = '0'
      const seen = spanWhole(OUT_OF_FOCUS, effect.easing, time)
      started.push(copy.animate(seen, totalMs))
    }
    const { element: unit } = units[index]
    if (!animations.has(unit)) animations.set(unit, animation)
  })

  if (effect.beam) {
    started.push(drawBeam(overlay, { startMs: waitMs, unitMs, totalMs }))
  }
  if (overlay.childElementCount > 0) {
    // The overlay shows, and the words it replaces don't, for exactly as long
    started.push(holdOpacity(overlay, 1, totalMs))
    for (const word of replaced) started.push(holdOpacity(word, 0, totalMs))
    text.after(overlay)
  }

  const letGo = () => {
    overlay.remove()
    box.style.overflow = overflow
    for (const { style } of elements) {
      style.willChange = ''
      style.transformOrigin = ''
    }
  }
  const settle = () => {
    for (const animation of started) animation.cancel()
    letGo()
  }
  // They all end together (spanWhole)
  started[0].onfinish = letGo
  const isPlaying = () => started[0].playState === 'running'
  return { animations, isPlaying, settle }
}
