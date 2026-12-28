import { type RefObject, useLayoutEffect, useRef, useState } from 'react'

import { useElementWidth } from './useElementWidth'
import { useFrameLoop } from './useFrameLoop'
import { useZoomInput } from './useZoomInput'

/** Any recording zooms in this much; a long one further, up to MAX_PX_PER_S. */
const MIN_MAX_ZOOM = 8
/** As close as the waveform still shows something new: a long recording has two peaks a second. */
const MAX_PX_PER_S = 12
/** Where the playhead lands when the view turns to it, from the left. */
const LANDS_AT = 0.1

interface TimelineViewOptions {
  durationMs: number
  positionAt: (now: number) => number
  /** What scrolls: the lanes' headers, which stay in place, then the timeline. */
  scroller: RefObject<HTMLDivElement | null>
  headers: RefObject<HTMLDivElement | null>
  /** Where Ctrl/Cmd + scroll, a pinch and the zoom keys zoom it: the whole player. */
  area: RefObject<HTMLElement | null>
}

/**
 * The part of a recording's timeline on screen: its zoom (1: all of it), the
 * sideways scroll, and the playhead kept in view until the person scrolls
 * away from it (`away`; `toPlayhead` goes back). The scroll itself is the
 * browser's own; only the part on screen, and half as much on each side, is
 * drawn (`drawn`), and it renders again only when that moves on.
 */
export function useTimelineView({
  durationMs,
  positionAt,
  scroller,
  headers,
  area,
}: TimelineViewOptions) {
  const [zoom, setZoom] = useState(1)
  const [half, setHalf] = useState(0)
  const [away, setAwayState] = useState(false)
  const awayRef = useRef(false)
  const scrollerWidth = useElementWidth(scroller)
  const headersWidth = useElementWidth(headers)
  const viewWidth = Math.max(0, scrollerWidth - headersWidth)
  const maxZoom = Math.max(
    MIN_MAX_ZOOM,
    ((durationMs / 1000) * MAX_PX_PER_S) / Math.max(1, viewWidth),
  )
  const width = Math.round(viewWidth * zoom)
  /** The moment that stays at `x` px of the view when the width changes. */
  const anchor = useRef({ ms: 0, x: 0 })
  /** The moment last zoomed around. */
  const held = useRef({ ms: 0 })
  const scrolledTo = useRef(0)

  const setAway = (next: boolean) => {
    if (awayRef.current === next) return
    awayRef.current = next
    setAwayState(next)
  }

  /** The playhead's place in the view, in px. */
  const playheadX = (now: number) =>
    (positionAt(now) / durationMs) * width - (scroller.current?.scrollLeft ?? 0)
  const inView = (x: number) => x > -1 && x < viewWidth + 1

  /** Takes in where the view is now. */
  const settle = () => {
    const left = scroller.current?.scrollLeft ?? 0
    scrolledTo.current = left
    if (width > 0) anchor.current = { ms: (left / width) * durationMs, x: 0 }
    setHalf(Math.floor(left / Math.max(1, viewWidth / 2)))
  }

  const scrollTo = (left: number) => {
    if (!scroller.current) return
    scroller.current.scrollLeft = left
    settle()
  }

  const toPlayhead = () => {
    setAway(false)
    const x = (positionAt(performance.now()) / durationMs) * width
    scrollTo(x - viewWidth * LANDS_AT)
  }

  const zoomTo = (next: number, at?: number) => {
    const to = Math.min(maxZoom, Math.max(1, next))
    if (to === zoom || width === 0) return
    const playhead = playheadX(performance.now())
    const x = at ?? (inView(playhead) ? playhead : viewWidth / 2)
    const left = scroller.current?.scrollLeft ?? 0
    // Zooming on around the same place keeps its moment: the scroll's rounding never adds up.
    const { ms } = held.current
    if (Math.abs((ms / durationMs) * width - left - x) > 2) {
      held.current.ms = ((left + x) / width) * durationMs
    }
    anchor.current = { ms: held.current.ms, x }
    setZoom(to)
  }

  /** The width last laid out. */
  const laidOut = useRef<number | null>(null)

  // Before the browser paints the new width, so the anchored moment never jumps.
  // A page that only comes back is where it was left, still following the playhead.
  useLayoutEffect(() => {
    if (laidOut.current === width) return
    laidOut.current = width
    const { ms, x } = anchor.current
    scrollTo((ms / durationMs) * width - x)
    setAway(!inView(playheadX(performance.now())))
  }, [width])

  useFrameLoop((now) => {
    if (zoom === 1) return
    if (inView(playheadX(now))) setAway(false)
    else if (!awayRef.current) toPlayhead()
  })

  const onScroll = () => {
    // Told as its page is put back, before it runs again: nothing to take in.
    if (!scroller.current) return
    if (scroller.current.scrollLeft === scrolledTo.current) return
    settle()
    setAway(!inView(playheadX(performance.now())))
  }

  // A wheel or a pinch moves many times between two frames: one zoom a frame.
  const pending = useRef<{ factor: number; clientX?: number } | null>(null)
  const applyPending = useRef(() => {})
  applyPending.current = () => {
    const { factor, clientX } = pending.current ?? { factor: 1 }
    pending.current = null
    const from =
      (scroller.current?.getBoundingClientRect().left ?? 0) + headersWidth
    zoomTo(
      zoom * factor,
      clientX === undefined
        ? undefined
        : Math.min(viewWidth, Math.max(0, clientX - from)),
    )
  }
  const zoomBy = (factor: number, clientX?: number) => {
    if (pending.current) {
      pending.current = {
        factor: pending.current.factor * factor,
        clientX: clientX ?? pending.current.clientX,
      }
      return
    }
    pending.current = { factor, clientX }
    requestAnimationFrame(() => applyPending.current())
  }
  useZoomInput(area, { zoomBy, zoomToFit: () => zoomTo(1) })

  const from = Math.max(0, Math.round(((half - 1) * viewWidth) / 2))
  return {
    /** The whole timeline's width; undefined: it fills the view. */
    zoomedWidth: zoom === 1 ? undefined : width,
    width,
    /** The part to draw, in px of the timeline. */
    drawn: { from, width: Math.min(width - from, Math.ceil(viewWidth * 2)) },
    /** How much time is on screen. */
    visibleMs: durationMs / zoom,
    away: away && zoom > 1,
    toPlayhead,
    onScroll,
    zoomIn: zoom < maxZoom ? () => zoomBy(2) : undefined,
    zoomOut: zoom > 1 ? () => zoomBy(0.5) : undefined,
  }
}

export type TimelineView = ReturnType<typeof useTimelineView>
