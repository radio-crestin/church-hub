import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'

import type { Point2 } from '../../types'

interface PlanMarkerProps {
  at: Point2
  /** Metres per marker unit: markers keep their size whatever the room's. */
  unit: number
  /** The invisible hit area's radius, at least 44 px across (useMinHitRadius). */
  hitRadius: number
  label: string
  name: string
  selected: boolean
  movable: boolean
  testId: string
  handlers: {
    onPointerDown: (event: PointerEvent<SVGElement>) => void
    onPointerMove: (event: PointerEvent<SVGElement>) => void
    onPointerUp: () => void
    onPointerCancel: () => void
    onKeyDown: (event: KeyboardEvent<SVGElement>) => void
  }
  onFocus: () => void
  children: ReactNode
}

/** A speaker or mic on the plan: its symbol, its name under it, a ring when selected. */
export function PlanMarker({
  at,
  unit,
  hitRadius,
  label,
  name,
  selected,
  movable,
  testId,
  handlers,
  onFocus,
  children,
}: PlanMarkerProps) {
  return (
    <g
      transform={`translate(${at.x} ${at.y})`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      data-testid={testId}
      className={`outline-none ${movable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
      style={{ touchAction: 'none' }}
      onFocus={onFocus}
      {...handlers}
    >
      <circle r={hitRadius} className="fill-transparent" />
      {selected && (
        <circle
          r={unit * 1.5}
          className="fill-none stroke-focus"
          strokeWidth={unit * 0.22}
        />
      )}
      {children}
      <text
        y={unit * 2.4}
        textAnchor="middle"
        fontSize={unit * 0.95}
        className="fill-fg-hint select-none"
      >
        {name}
      </text>
    </g>
  )
}
