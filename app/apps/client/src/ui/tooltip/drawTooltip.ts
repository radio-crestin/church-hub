import { type FoundTooltip, labelOf } from './findTooltip'
import { placeTooltip, type TooltipSide } from './placeTooltip'
import { visibleRect } from './visibleRect'

const TOOLTIP_ID = 'app-tooltip'

const ARROW_SIDE: Record<TooltipSide, string> = {
  top: 'top-full border-t-fg border-x-transparent border-b-transparent',
  bottom: 'bottom-full border-b-fg border-x-transparent border-t-transparent',
  left: 'left-full border-l-fg border-y-transparent border-r-transparent',
  right: 'right-full border-r-fg border-y-transparent border-l-transparent',
}

export interface DrawnTooltip {
  /** Puts it beside its button again, after a scroll. */
  place: () => void
  remove: () => void
}

function drawPart(className: string, text = ''): HTMLDivElement {
  const part = document.createElement('div')
  part.className = className
  part.textContent = text
  return part
}

/**
 * Draws the tooltip beside its button: below, or on the side that
 * `data-tooltip-side` asks for, on the button or on what holds it.
 */
export function drawTooltip({ anchor, text }: FoundTooltip): DrawnTooltip {
  const bubble = drawPart(
    'fixed top-0 left-0 z-[99999] pointer-events-none w-max max-w-[min(20rem,calc(100vw-16px))]',
  )
  bubble.id = TOOLTIP_ID
  bubble.role = 'tooltip'
  const arrow = drawPart('')
  bubble.append(
    drawPart(
      'px-2 py-1 text-xs font-medium text-app bg-fg rounded-md break-words whitespace-pre-line',
      text,
    ),
    arrow,
  )
  // A dialog, like a page in full screen, covers all that is outside it.
  const covering = anchor.closest('dialog') ?? document.fullscreenElement
  ;(covering?.contains(anchor) ? covering : document.body).append(bubble)

  const place = () => {
    // Measured from the window's corner, or from its dialog's where a dialog
    // is moved by a transform.
    bubble.style.transform = ''
    const { left, top, width, height } = bubble.getBoundingClientRect()
    const sideFrom = anchor.closest<HTMLElement>('[data-tooltip-side]')
    const side = (sideFrom?.dataset.tooltipSide as TooltipSide) ?? 'bottom'
    const placement = placeTooltip(
      side,
      visibleRect(anchor),
      { width, height },
      { width: window.innerWidth, height: window.innerHeight },
    )
    bubble.style.transform = `translate(${Math.round(placement.left - left)}px, ${Math.round(placement.top - top)}px)`
    arrow.className = `absolute border-4 ${ARROW_SIDE[placement.side]}`
    const isAbove = placement.side === 'top' || placement.side === 'bottom'
    arrow.style.left = isAbove ? `${placement.arrowOffset - 4}px` : ''
    arrow.style.top = isAbove ? '' : `${placement.arrowOffset - 4}px`
  }
  place()

  // What it adds to the button's name is read out too.
  const describes =
    text !== labelOf(anchor) && !anchor.hasAttribute('aria-describedby')
  if (describes) anchor.setAttribute('aria-describedby', TOOLTIP_ID)

  return {
    place,
    remove: () => {
      bubble.remove()
      if (describes) anchor.removeAttribute('aria-describedby')
    },
  }
}
