import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { MicSymbol } from './MicSymbol'
import { PlanGrid } from './PlanGrid'
import { PlanMarker } from './PlanMarker'
import { SpeakerSymbol } from './SpeakerSymbol'
import { useMinHitRadius } from '../../hooks/useMinHitRadius'
import { usePlanDrag } from '../../hooks/usePlanDrag'
import type { Point2, Room, RoomItem } from '../../types'
import { formatMetres } from '../../utils/formatMetres'
import { outlineBounds } from '../../utils/outlineBounds'

interface RoomPlanProps {
  room: Room
  floor: Point2[]
  selected: RoomItem | null
  onSelect: (item: RoomItem) => void
  onMove: (item: RoomItem, to: Point2) => void
  /** False without mixing.setup: items are selected, never moved. */
  movable: boolean
}

const isSelected = (selected: RoomItem | null, item: RoomItem) =>
  selected?.kind === item.kind && selected.id === item.id

/**
 * The room seen from above, the front wall at the top: its floor, a 1 m grid,
 * the speakers (aimed) and the measurement-mic positions, dragged to move them.
 */
export function RoomPlan({
  room,
  floor,
  selected,
  onSelect,
  onMove,
  movable,
}: RoomPlanProps) {
  const { t, i18n } = useTranslation('mixing')
  const svgRef = useRef<SVGSVGElement>(null)
  const clipId = `room-plan-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  const { handlers, placeOf } = usePlanDrag(svgRef, onMove, onSelect, movable)

  const b = outlineBounds(floor)
  const span = Math.max(b.maxX - b.minX, b.maxY - b.minY, 1)
  const unit = span / 45
  const pad = unit * 6
  const viewBox = [
    b.minX - pad,
    b.minY - pad,
    b.maxX - b.minX + pad * 2,
    b.maxY - b.minY + pad * 2,
  ].join(' ')
  const outline = floor.map((p) => `${p.x},${p.y}`).join(' ')
  const hitRadius = useMinHitRadius(svgRef, unit * 2.2, viewBox)

  return (
    <svg
      ref={svgRef}
      viewBox={viewBox}
      className="h-full w-full select-none"
      role="group"
      aria-label={t('rooms.plan.label', { room: room.name })}
      data-testid="room-plan"
    >
      <clipPath id={clipId}>
        <polygon points={outline} />
      </clipPath>
      <PlanGrid bounds={b} unit={unit} clipId={clipId} />
      <polygon
        points={outline}
        className="fill-none stroke-fg"
        strokeWidth={unit * 0.16}
        strokeLinejoin="round"
      />
      <text
        x={(b.minX + b.maxX) / 2}
        y={b.minY - unit * 1.4}
        textAnchor="middle"
        fontSize={unit}
        className="fill-fg-hint"
      >
        {t('rooms.plan.front')}
      </text>
      <text
        x={(b.minX + b.maxX) / 2}
        y={b.maxY + unit * 2.6}
        textAnchor="middle"
        fontSize={unit}
        className="fill-fg-hint"
      >
        {formatMetres(b.maxX - b.minX, i18n.language)}
      </text>
      <text
        x={b.maxX + unit * 1.2}
        y={(b.minY + b.maxY) / 2}
        dominantBaseline="middle"
        fontSize={unit}
        className="fill-fg-hint"
      >
        {formatMetres(b.maxY - b.minY, i18n.language)}
      </text>

      {room.speakers.map((speaker) => {
        if (!speaker.position) return null
        const item: RoomItem = { kind: 'speaker', id: speaker.id }
        return (
          <PlanMarker
            key={speaker.id}
            at={placeOf(item, speaker.position)}
            unit={unit}
            hitRadius={hitRadius}
            name={speaker.name}
            label={t('rooms.plan.speaker', { name: speaker.name })}
            selected={isSelected(selected, item)}
            movable={movable}
            testId={`room-plan-speaker-${speaker.id}`}
            handlers={handlers(item, speaker.position)}
            onFocus={() => onSelect(item)}
          >
            <SpeakerSymbol
              unit={unit}
              aimDeg={speaker.aimDeg ?? 0}
              showCone={speaker.aimDeg !== undefined && speaker.role !== 'sub'}
            />
          </PlanMarker>
        )
      })}

      {room.micPositions.map((mic) => {
        const item: RoomItem = { kind: 'mic', id: mic.id }
        return (
          <PlanMarker
            key={mic.id}
            at={placeOf(item, mic.position)}
            unit={unit}
            hitRadius={hitRadius}
            name={mic.name}
            label={t('rooms.plan.mic', { name: mic.name })}
            selected={isSelected(selected, item)}
            movable={movable}
            testId={`room-plan-mic-${mic.id}`}
            handlers={handlers(item, mic.position)}
            onFocus={() => onSelect(item)}
          >
            <MicSymbol unit={unit} primary={mic.primary === true} />
          </PlanMarker>
        )
      })}
    </svg>
  )
}
