import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useState,
} from 'react'

import type { Point2, RoomItem } from '../types'
import { nudgeOf } from '../utils/nudgeOf'
import { roundCm } from '../utils/roundCm'
import { svgPoint } from '../utils/svgPoint'

interface Drag {
  item: RoomItem
  /** Where the pointer grabbed it, from the item's centre. */
  offset: Point2
  at: Point2
}

/**
 * Moving speakers and mics on the plan: dragged with a pointer (the new place
 * is saved on release) or nudged with the arrow keys (10 cm, Shift 1 cm).
 */
export function usePlanDrag(
  svgRef: RefObject<SVGSVGElement | null>,
  onMove: (item: RoomItem, to: Point2) => void,
  onSelect: (item: RoomItem) => void,
  enabled: boolean,
) {
  const [drag, setDrag] = useState<Drag | null>(null)

  const pointerAt = (event: PointerEvent) =>
    svgRef.current
      ? svgPoint(svgRef.current, event.clientX, event.clientY)
      : null

  const handlers = (item: RoomItem, position: Point2) => ({
    onPointerDown: (event: PointerEvent<SVGElement>) => {
      onSelect(item)
      const at = pointerAt(event)
      if (!enabled || !at) return
      event.currentTarget.setPointerCapture(event.pointerId)
      setDrag({
        item,
        offset: { x: at.x - position.x, y: at.y - position.y },
        at: position,
      })
    },
    onPointerMove: (event: PointerEvent<SVGElement>) => {
      const at = pointerAt(event)
      if (!drag || !at) return
      setDrag({
        ...drag,
        at: { x: at.x - drag.offset.x, y: at.y - drag.offset.y },
      })
    },
    onPointerUp: () => {
      if (!drag) return
      setDrag(null)
      const moved = drag.at.x !== position.x || drag.at.y !== position.y
      if (moved)
        onMove(drag.item, { x: roundCm(drag.at.x), y: roundCm(drag.at.y) })
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown: (event: KeyboardEvent<SVGElement>) => {
      const step = nudgeOf(event.key, event.shiftKey)
      if (!step || !enabled) return
      event.preventDefault()
      onMove(item, {
        x: roundCm(position.x + step.x),
        y: roundCm(position.y + step.y),
      })
    },
  })

  /** Where an item is drawn: under the pointer while it is dragged. */
  const placeOf = (item: RoomItem, position: Point2): Point2 =>
    drag && drag.item.kind === item.kind && drag.item.id === item.id
      ? drag.at
      : position

  return { handlers, placeOf, dragging: drag !== null }
}
