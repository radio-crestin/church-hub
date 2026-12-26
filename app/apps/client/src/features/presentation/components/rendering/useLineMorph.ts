import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import type { LeavingLinesData } from './LeavingLines'
import { isTextEffect } from './text-effects/isTextEffect'
import type { TextEntrance, useTextEffect } from './text-effects/useTextEffect'
import type { SlideAnimationConfig } from './useSlideAnimation'
import { animateIn } from './utils/animateIn'
import { enteringOpacity } from './utils/enteringOpacity'
import { glideFrom } from './utils/glideFrom'
import { glideIntoPlace, type Shift } from './utils/glideIntoPlace'
import { type DrawnKeys, keySlideLines } from './utils/keySlideLines'
import type { SlideLine } from './utils/splitSlideLines'
import { FACTORY_TRANSITIONS } from '../../utils/factoryTransitions'
import type { TokenMode } from '../../utils/tokenizeLine'

/**
 * Where lines and words sit in the layout, without any glide, by key; null
 * for one that isn't laid out.
 */
type Places = Map<string, Shift | null>

/** What the text looked like when it was last drawn. */
interface Drawn extends DrawnKeys {
  /** Where each line and word sat as the text effect under way began */
  places: Places
  fontSize: number | null
  morph: number | null
  generation: number
}

interface UseLineMorphOptions {
  lines: SlideLine[]
  /** How the lines are cut: a changed reference line keeps its unchanged parts */
  mode: TokenMode
  /** SlideLayer.morph: a new number when a slide change morphs this text */
  morph: number | null
  enter: SlideAnimationConfig
  exit: SlideAnimationConfig
  /** SlideLayer.rejectMorph */
  onReject?: () => void
  /** SlideLayer.entrance: how the text's first draw comes in */
  entrance: TextEntrance | null
  effect: ReturnType<typeof useTextEffect>
}

/**
 * Kept words that the new layout moves by less than this (in em) snap
 * instead of gliding: a line re-centred by a sliver of a glyph.
 */
const MIN_GLIDE_EM = 0.05

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function placeOf(element: HTMLElement | undefined): Shift | null {
  if (!element?.offsetParent) return null
  const { offsetLeft: x, offsetTop: y } = element
  // A line that moves on its own is what its words are placed in meanwhile
  const line = element.offsetParent.closest<HTMLElement>('[data-line]')
  return line ? { x: x + line.offsetLeft, y: y + line.offsetTop } : { x, y }
}

/** Whether nothing moved, but for the pixel an offset may be rounded by. */
const samePlaces = (before: Places, now: Places) =>
  before.size === now.size &&
  [...now].every(([key, place]) => {
    const was = before.get(key)
    if (!was || !place) return was === place
    return Math.abs(was.x - place.x) <= 1 && Math.abs(was.y - place.y) <= 1
  })

/**
 * Animates only what a slide change touched, down to single words: lines and
 * words kept from the previous slide keep their nodes and stay still (or
 * glide, when something before them moved them), new lines and words play the
 * enter transition or text effect, and the ones that left play the exit transition where they
 * were (`leaving`, drawn by LeavingLines). A morph needs the text to keep its
 * fitted size; otherwise the kept words would change size too, and the change
 * is handed back as a whole-slide crossfade.
 *
 * The text calls `rejects` with its new fitted size before applying it, and
 * `play` once applied, from the same layout effect, before the browser paints.
 */
export function useLineMorph({
  lines,
  mode,
  morph,
  enter,
  exit,
  onReject,
  entrance,
  effect,
}: UseLineMorphOptions) {
  const drawn = useRef<Drawn>({
    lines: [],
    lineKeys: [],
    tokenKeys: [],
    places: new Map(),
    fontSize: null,
    morph,
    generation: 0,
  })
  const units = useRef(new Map<string, HTMLElement>())
  const entering = useRef(new Map<string, Animation>())
  const glides = useRef(new Map<string, Animation>())
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const [leaving, setLeaving] = useState<LeavingLinesData[]>([])

  const keyed = useMemo(
    () =>
      keySlideLines(drawn.current, lines, drawn.current.generation + 1, mode),
    [lines, mode],
  )
  const { lineKeys, tokenKeys, lineMatch, tokenMatch } = keyed

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  const unitRef = useCallback((key: string, element: HTMLElement | null) => {
    if (element) units.current.set(key, element)
    else units.current.delete(key)
  }, [])

  const isNewMorph = morph !== null && morph !== drawn.current.morph

  const placesOf = (text: Pick<Drawn, 'lineKeys' | 'tokenKeys'>): Places =>
    new Map(
      [...text.lineKeys, ...text.tokenKeys.flat()].map((key) => [
        key,
        placeOf(units.current.get(key)),
      ]),
    )

  // Where the old slide's words sit and how far they had come in, read off the
  // page once, just before the new slide replaces them (a word that is gone
  // can't be asked any more): a kept word glides from where it really was,
  // whatever moved it since it was drawn (a preview laid out late), and one
  // that leaves fades out from how much of it was seen.
  const left = useRef<{
    morph: number | null
    places: Places
    opacities: Map<string, number>
  }>({ morph, places: new Map(), opacities: new Map() })
  if (isNewMorph && left.current.morph !== morph) {
    left.current = {
      morph,
      places: placesOf(drawn.current),
      opacities: new Map(
        [...entering.current].map(([key, animation]) => [
          key,
          enteringOpacity(animation),
        ]),
      ),
    }
  }

  /** Laid out anew (another size), a text no longer fits the effect it is in. */
  const settleIfMoved = () => {
    if (!effect.isPlaying()) return
    const places = placesOf({ lineKeys, tokenKeys })
    if (!samePlaces(drawn.current.places, places)) effect.settle()
  }
  useLayoutEffect(() => {
    if (!isNewMorph && drawn.current.lineKeys === lineKeys) settleIfMoved()
  })

  const rejects = (fontSize: number): boolean => {
    const before = drawn.current.fontSize
    if (!isNewMorph || before === null || before === fontSize) return false
    onReject?.()
    return true
  }

  /**
   * Draws the words that left over the new text, fading out (LeavingLines).
   * Whether any did.
   */
  const leave = (): boolean => {
    const before = drawn.current
    const { opacities } = left.current
    const keptTokens = new Map<number, Set<number>>()
    lineMatch.forEach((match, line) => {
      if (match === null) return
      const kept = tokenMatch[line].filter((token) => token !== null)
      keptTokens.set(match, new Set(kept))
    })
    const leaves = before.tokenKeys.map((keys, line) =>
      keys.map((_, token) => !keptTokens.get(line)?.has(token)),
    )
    if (!leaves.flat().some(Boolean) || (exit.type ?? 'fade') === 'none') {
      return false
    }
    const data: LeavingLinesData = {
      id: before.generation,
      lines: before.lines,
      lineKeys: before.lineKeys,
      tokenKeys: before.tokenKeys,
      leaves,
      fromOpacity: before.tokenKeys.map((keys, line) =>
        keys.map(
          (key) =>
            (opacities.get(key) ?? 1) *
            (opacities.get(before.lineKeys[line]) ?? 1),
        ),
      ),
      fontSize: before.fontSize ?? 0,
    }
    setLeaving((current) => [...current, data])
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      setLeaving((current) => current.filter((item) => item !== data))
    }, exit.duration ?? FACTORY_TRANSITIONS.slideTransitionOut.duration)
    timers.current.add(timer)
    return true
  }

  /** Plays a text effect on these lines and words, together. */
  const playEffect = (keys: string[], how: TextEntrance) => {
    const elements = keys.flatMap((key) => units.current.get(key) ?? [])
    const animations = effect.play(elements, how)
    for (const [key, element] of units.current) {
      const animation = animations.get(element)
      if (animation) entering.current.set(key, animation)
    }
  }

  /** Brings the lines and words a slide change added in. */
  const enterUnits = (keys: string[], replacing: boolean) => {
    const { type, duration } = enter
    if (isTextEffect(type)) {
      const durationMs =
        duration ?? FACTORY_TRANSITIONS.slideTransitionIn.duration
      playEffect(keys, { type, durationMs, replacing })
      return
    }
    effect.settle()
    for (const key of keys) {
      const element = units.current.get(key)
      const animation = element ? animateIn(element, enter) : null
      if (animation) entering.current.set(key, animation)
    }
  }

  /**
   * Where each kept word that moved starts its glide. Reads only, all before
   * any animation starts, so measuring never forces a layout mid-way.
   */
  const measureGlides = (places: Places, fontSize: number) => {
    const starts = new Map<string, Shift>()
    if ((enter.type ?? 'fade') === 'none' || prefersReducedMotion()) {
      return starts
    }
    lines.forEach((line, index) => {
      if (lineMatch[index] === null) return
      line.tokens.forEach((token, i) => {
        const key = tokenKeys[index][i]
        const element = units.current.get(key)
        const was = left.current.places.get(key)
        const now = places.get(key)
        if (!token.glides || tokenMatch[index][i] === null) return
        if (!element || !was || !now) return
        const from = glideFrom(
          element,
          glides.current.get(key),
          { x: was.x - now.x, y: was.y - now.y },
          fontSize * MIN_GLIDE_EM,
        )
        if (from) starts.set(key, from)
      })
    })
    return starts
  }

  const animate = (places: Places, fontSize: number) => {
    const glideStarts = measureGlides(places, fontSize)
    const glideMs =
      enter.duration ?? FACTORY_TRANSITIONS.slideTransitionIn.duration
    for (const [key, from] of glideStarts) {
      const element = units.current.get(key)
      if (!element) continue
      glides.current.set(
        key,
        glideIntoPlace(element, glides.current.get(key), from, glideMs),
      )
    }
    const added = lineKeys.flatMap((lineKey, index) =>
      lineMatch[index] === null
        ? [lineKey]
        : tokenKeys[index].filter((_, i) => tokenMatch[index][i] === null),
    )
    const replacing = leave()
    enterUnits(added, replacing)
    const present = new Set([...lineKeys, ...tokenKeys.flat()])
    for (const map of [entering.current, glides.current]) {
      for (const key of map.keys()) if (!present.has(key)) map.delete(key)
    }
  }

  const play = (fontSize: number) => {
    // Every read first (the new layout), then every animation, in one frame
    const comesIn = drawn.current.fontSize === null ? entrance : null
    const places =
      isNewMorph || comesIn ? placesOf({ lineKeys, tokenKeys }) : new Map()
    if (isNewMorph) animate(places, fontSize)
    else if (comesIn) playEffect(lineKeys, comesIn)
    // Another look (a highlight) shows at once
    else if (drawn.current.lines !== lines) effect.settle()
    else {
      settleIfMoved()
      drawn.current.fontSize = fontSize
      return
    }
    drawn.current = {
      lines,
      lineKeys,
      tokenKeys,
      places,
      fontSize,
      morph,
      generation: drawn.current.generation + 1,
    }
  }

  return {
    lineKeys,
    tokenKeys,
    lineMatch,
    tokenMatch,
    unitRef,
    leaving,
    rejects,
    play,
  }
}
