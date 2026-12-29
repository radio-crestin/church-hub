import { Touchpad } from 'lucide-react'
import { type PointerEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { WebPageInput } from '../types'

export interface PagePoint {
  x: number
  y: number
}

/** A finger that moved less than this tapped. */
const TAP_PX = 6
/** The pointer goes this much further than the finger, across the pad. */
const SPEED = 1.3
const WHEEL_SPEED = 3

const within = (value: number) => Math.min(1, Math.max(0, value))

interface WebPageTouchpadProps {
  send: (input: WebPageInput) => void
  pointer: PagePoint
  onPointerChange: (pointer: PagePoint) => void
  /** Beside the open keyboard only its name fits. */
  small?: boolean
}

/**
 * Under a page's small picture on a phone: one finger moves the page's
 * pointer, a tap clicks where it is, two fingers scroll.
 */
export function WebPageTouchpad({
  send,
  pointer,
  onPointerChange,
  small = false,
}: WebPageTouchpadProps) {
  const { t } = useTranslation('presentation')
  const fingersRef = useRef(new Map<number, PagePoint>())
  const gestureRef = useRef({ moved: 0, most: 0 })

  const onDown = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    const fingers = fingersRef.current
    if (fingers.size === 0) gestureRef.current = { moved: 0, most: 0 }
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    gestureRef.current.most = Math.max(gestureRef.current.most, fingers.size)
  }
  const onMove = (event: PointerEvent) => {
    const fingers = fingersRef.current
    const last = fingers.get(event.pointerId)
    if (!last) return
    const dx = event.clientX - last.x
    const dy = event.clientY - last.y
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    gestureRef.current.moved += Math.hypot(dx, dy)
    if (gestureRef.current.moved < TAP_PX) return
    if (fingers.size > 1) {
      // Each finger brings its half of the turn.
      const half = -WHEEL_SPEED / fingers.size
      send({ kind: 'wheel', ...pointer, dx: dx * half, dy: dy * half })
      return
    }
    if (gestureRef.current.most > 1) return
    const { width } = event.currentTarget.getBoundingClientRect()
    const step = SPEED / width
    // The picture is wider than tall: the pointer goes as far both ways.
    const { innerWidth } = window
    const next = {
      x: within(pointer.x + dx * step),
      y: within(pointer.y + (dy * step * innerWidth) / (innerWidth * (9 / 16))),
    }
    onPointerChange(next)
    send({ kind: 'move', ...next })
  }
  const onUp = (event: PointerEvent) => {
    fingersRef.current.delete(event.pointerId)
    const { moved, most } = gestureRef.current
    if (moved >= TAP_PX || most > 1) return
    send({ kind: 'down', ...pointer, clicks: 1 })
    send({ kind: 'up', ...pointer, clicks: 1 })
  }

  return (
    <div
      data-testid="web-page-touchpad"
      className={`flex touch-none select-none items-center justify-center rounded-xl border border-line bg-panel text-center text-fg-label ${small ? 'h-24 shrink-0 gap-2' : 'min-h-40 flex-1 flex-col gap-2 p-4'}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={(event) => fingersRef.current.delete(event.pointerId)}
    >
      <Touchpad size={small ? 20 : 26} strokeWidth={1.5} aria-hidden />
      <span className="text-sm font-medium text-fg-body">
        {t('webPage.touchpad')}
      </span>
      {!small && (
        <span className="max-w-60 text-sm text-fg-hint">
          {t('webPage.touchpadHint')}
        </span>
      )}
    </div>
  )
}
