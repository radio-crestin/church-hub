import { type PointerEvent, useEffect, useRef, useState } from 'react'

import { WebPageKeyboard } from './WebPageKeyboard'
import { WebPageView } from './WebPageView'
import { usePictureBox } from '../hooks/usePictureBox'
import { SectionShade } from '../section/components/SectionShade'
import { SectionTool } from '../section/components/SectionTool'
import type { SectionDraft } from '../section/hooks/useSectionDraft'
import type { OpenWebPage, WebPageInput } from '../types'
import { partOfPicture } from '../utils/partOfPicture'

/** A finger that moved this far scrolls; less is a tap. */
const DRAG_PX = 8
/** Presses this soon after each other, in one place, are a double click. */
const AGAIN_MS = 500
const AGAIN_PX = 5

interface WebPageStageProps {
  page: OpenWebPage
  /** As wide as the page is on the screens, whatever its picture's size here. */
  pageWidth: number
  /** Off, the page is only watched: nothing done here reaches it. */
  canControl: boolean
  send: (input: WebPageInput) => void
  /** The section the screens show, while it is chosen here. */
  draft: SectionDraft
  /** Escape while the page has the keyboard; absent, a click never gives it. */
  onEscape?: () => void
}

/**
 * The page's live picture, used like the page itself: clicks, the wheel, a
 * finger and, once it was clicked, the keyboard go to the page. A blue line
 * says that it has the keyboard. What is beside the section the screens show is
 * dimmed, and still the page's to click. It fills the box it is put in.
 */
export function WebPageStage({
  page,
  pageWidth,
  canControl,
  send,
  draft,
  onEscape,
}: WebPageStageProps) {
  const viewRef = useRef<HTMLDivElement>(null)
  const keyboardRef = useRef<HTMLTextAreaElement>(null)
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  /** Where the button went down or was moved to: let go outside, it is let go there. */
  const heldRef = useRef<{ x: number; y: number } | null>(null)
  const lastPressRef = useRef({ x: 0, y: 0, at: 0, clicks: 0 })
  const [hasKeys, setHasKeys] = useState(false)
  const isReady = page.status === 'ready'
  const controls = canControl && isReady && !draft.isSelecting
  const box = usePictureBox(viewRef)

  const at = (event: { clientX: number; clientY: number }) =>
    viewRef.current &&
    partOfPicture(viewRef.current, event.clientX, event.clientY)

  // React listens to the wheel passively: it could not keep the page here
  // from scrolling too.
  useEffect(() => {
    const view = viewRef.current
    if (!view || !controls) return
    const onWheel = (event: WheelEvent) => {
      const part = partOfPicture(view, event.clientX, event.clientY)
      if (!part) return
      event.preventDefault()
      const step = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 40 : 1
      const [dx, dy] = [event.deltaX * step, event.deltaY * step]
      send({ kind: 'wheel', ...part, dx, dy })
    }
    view.addEventListener('wheel', onWheel, { passive: false })
    return () => view.removeEventListener('wheel', onWheel)
  }, [controls, send])

  /** A pointer's press doesn't say if it is a double click's second. */
  const countClicks = ({ clientX: x, clientY: y, timeStamp }: PointerEvent) => {
    const last = lastPressRef.current
    const isAgain =
      timeStamp - last.at < AGAIN_MS &&
      Math.hypot(x - last.x, y - last.y) < AGAIN_PX
    const clicks = isAgain ? last.clicks + 1 : 1
    lastPressRef.current = { x, y, at: timeStamp, clicks }
    return clicks
  }

  const press = (event: PointerEvent) => {
    const part = at(event)
    if (!part || event.button !== 0) return
    keyboardRef.current?.focus({ preventScroll: true })
    // Keeps the focus on the field, and the pointer here while it is down.
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    if (event.pointerType === 'touch') {
      dragRef.current = { x: event.clientX, y: event.clientY, moved: false }
      return
    }
    heldRef.current = part
    send({ kind: 'down', ...part, clicks: countClicks(event) })
  }
  const move = (event: PointerEvent) => {
    const part = at(event)
    const drag = dragRef.current
    if (!part) return
    if (heldRef.current) heldRef.current = part
    if (!drag) return send({ kind: 'move', ...part })
    const dx = drag.x - event.clientX
    const dy = drag.y - event.clientY
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_PX) return
    dragRef.current = { x: event.clientX, y: event.clientY, moved: true }
    // The page follows the finger, at the size it is shown here.
    const shown = viewRef.current?.getBoundingClientRect().width
    const scale = shown ? pageWidth / shown : 1
    send({ kind: 'wheel', ...part, dx: dx * scale, dy: dy * scale })
  }
  const release = (event: PointerEvent) => {
    const held = heldRef.current
    const part = at(event) ?? held
    const drag = dragRef.current
    dragRef.current = null
    heldRef.current = null
    // Pressed before the page took presses, as over the section tool: none of its.
    if (!held && !drag) return
    if (!part || drag?.moved) return
    if (drag) send({ kind: 'down', ...part, clicks: 1 })
    send({
      kind: 'up',
      ...part,
      clicks: drag ? 1 : lastPressRef.current.clicks,
    })
  }

  /** The press was taken away, as when the operator leaves for another page. */
  const letGo = () => {
    dragRef.current = null
    if (heldRef.current) send({ kind: 'up', ...heldRef.current, clicks: 1 })
    heldRef.current = null
  }

  return (
    <div
      data-testid="web-page-stage"
      data-has-keys={hasKeys || undefined}
      className={`absolute inset-0 overflow-hidden rounded-lg bg-black shadow-[0_0_0_1px_var(--color-line)] ${controls ? 'touch-none' : ''}`}
      onPointerDown={controls ? press : undefined}
      onPointerMove={controls ? move : undefined}
      onPointerUp={controls ? release : undefined}
      onPointerCancel={letGo}
    >
      <div ref={viewRef} className="absolute inset-0">
        {isReady && <WebPageView pageId={page.id} session={page.id} isWhole />}
      </div>
      {isReady && box && draft.isSelecting && (
        <SectionTool box={box} draft={draft} />
      )}
      {isReady && box && !draft.isSelecting && page.section && (
        <SectionShade box={box} section={page.section} />
      )}
      {controls && onEscape && (
        <WebPageKeyboard
          ref={keyboardRef}
          send={send}
          onEscape={onEscape}
          onFocusChange={setHasKeys}
          className="absolute left-0 top-0 h-px w-px resize-none overflow-hidden border-0 p-0 opacity-0 outline-none"
        />
      )}
      {hasKeys && (
        <div className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_2px_var(--color-focus)]" />
      )}
    </div>
  )
}
