import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  KEYBOARD_PRIORITY,
  useKeyboardNavigationHandler,
} from '~/features/keyboard-shortcuts'
import { SectionShade } from './SectionShade'
import type { PictureBox } from '../../hooks/usePictureBox'
import type { WebPageSection } from '../../types'
import type { SectionDraft } from '../hooks/useSectionDraft'
import { gripAt } from '../utils/gripAt'
import {
  type Grip,
  moveSection,
  resizeSection,
  sectionBetween,
} from '../utils/shapeSection'

/** A hand that moved less drew nothing. */
const DRAWN_PX = 6
const STEP = 0.01
/** What an arrow key starts from when nothing is drawn yet. */
const MIDDLE: WebPageSection = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }
const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
}
/** What else moves the slides: not while a section is chosen. */
const SLIDE_KEYS = [' ', 'PageUp', 'PageDown']
const CORNERS = ['-left-1.5 -top-1.5', '-right-1.5 -top-1.5']
  .concat(['-bottom-1.5 -left-1.5', '-bottom-1.5 -right-1.5'])
  .map((at) => `${at} block`)
/** Only a mouse takes hold of a side. */
const SIDES = ['-left-1.5 top-1/2 -mt-1.5', '-right-1.5 top-1/2 -mt-1.5']
  .concat(['-top-1.5 left-1/2 -ml-1.5', '-bottom-1.5 left-1/2 -ml-1.5'])
  .map((at) => `${at} block touch:hidden`)

function cursorOf(grip: Grip | null) {
  if (!grip) return 'crosshair'
  if (!grip.x && !grip.y) return 'move'
  if (!grip.y) return 'ew-resize'
  if (!grip.x) return 'ns-resize'
  return grip.x === grip.y ? 'nwse-resize' : 'nesw-resize'
}

/** What the hand that is down does: `grip` null draws a new section. */
interface Hand {
  pointerId: number
  grip: Grip | null
  from: { x: number; y: number }
  before: WebPageSection | null
}

/**
 * Over the page's picture while its section is chosen: a drag draws one, or
 * moves it, or pulls its edges; the arrow keys do too. Nothing reaches the page,
 * or moves the slides.
 */
export function SectionTool({
  box,
  draft,
}: {
  box: PictureBox
  draft: SectionDraft
}) {
  const { t } = useTranslation('presentation')
  const toolRef = useRef<HTMLDivElement>(null)
  const handRef = useRef<Hand | null>(null)
  const [cursor, setCursor] = useState('crosshair')
  const { section, smallest, draw } = draft

  useEffect(() => toolRef.current?.focus({ preventScroll: true }), [])

  const pointOf = ({ currentTarget, clientX, clientY }: PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect()
    return {
      x: (clientX - left - box.left) / box.width,
      y: (clientY - top - box.top) / box.height,
    }
  }
  const gripOf = (event: PointerEvent) =>
    section &&
    gripAt(pointOf(event), section, box, event.pointerType === 'touch')

  const down = (event: PointerEvent) => {
    if (event.button !== 0 || handRef.current) return
    toolRef.current?.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    handRef.current = {
      pointerId: event.pointerId,
      grip: gripOf(event),
      from: pointOf(event),
      before: section,
    }
  }
  const move = (event: PointerEvent) => {
    const hand = handRef.current
    if (!hand) return setCursor(cursorOf(gripOf(event)))
    if (hand.pointerId !== event.pointerId) return
    const { grip, from, before } = hand
    const at = pointOf(event)
    const by = { x: at.x - from.x, y: at.y - from.y }
    if (!grip || !before) {
      const drawn = Math.hypot(by.x * box.width, by.y * box.height)
      if (drawn >= DRAWN_PX) draw(sectionBetween(from, at, smallest))
    } else if (grip.x || grip.y) {
      draw(resizeSection(before, grip, by, smallest))
    } else {
      draw(moveSection(before, by))
    }
  }
  const release = (event: PointerEvent) => {
    if (handRef.current?.pointerId !== event.pointerId) return
    handRef.current = null
  }
  const letGo = (event: PointerEvent) => {
    if (handRef.current?.pointerId !== event.pointerId) return
    const { before } = handRef.current
    handRef.current = null
    if (before) draw(before)
  }

  const press = (event: KeyboardEvent) => {
    // The Next and Previous someone set up for the slides move them from anywhere.
    if (!event.isTrusted) return false
    const by = ARROWS[event.key]
    if (by) {
      const from = section ?? MIDDLE
      draw(
        event.shiftKey
          ? resizeSection(from, { x: 1, y: 1 }, by, smallest)
          : moveSection(from, by),
      )
    } else if (event.key === 'Enter' && section) {
      draft.use()
    } else if (!SLIDE_KEYS.includes(event.key)) {
      return false
    } else if (event.target instanceof HTMLButtonElement) {
      return true
    }
    event.preventDefault()
    return true
  }
  useKeyboardNavigationHandler(
    'web-page-section',
    KEYBOARD_PRIORITY.MODAL,
    press,
  )

  return (
    <div
      ref={toolRef}
      role="application"
      aria-label={t('webPage.section.keys')}
      tabIndex={0}
      data-testid="web-page-section-tool"
      className="absolute inset-0 touch-none select-none overflow-hidden rounded-lg outline-none"
      style={{ cursor }}
      // Text selected in the app would be dragged along, and end the drag.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={letGo}
    >
      <SectionShade box={box} section={section} isSelecting>
        {[...CORNERS, ...SIDES].map((at) => (
          <span
            key={at}
            className={`absolute h-3 w-3 rounded-[3px] bg-white ring-[1.5px] ring-focus ${at}`}
          />
        ))}
      </SectionShade>
    </div>
  )
}
