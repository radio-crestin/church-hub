import { StageItemShape } from './StageItemShape'
import type { StagePositionUi } from '../types'

interface StageItemMarkerProps {
  item: StagePositionUi['items'][number]
  widthM: number
  depthM: number
}

/**
 * One person or thing on the stage at its spot: its kind's shape, a tick the
 * way it faces, the primary ring when it is the one the question is about,
 * and its label under it (over it at the front edge, inward at the sides).
 */
export function StageItemMarker({
  item,
  widthM,
  depthM,
}: StageItemMarkerProps) {
  const left = (Math.min(item.x, widthM) / widthM) * 100
  const bottom = (Math.min(item.y, depthM) / depthM) * 100
  // 0 faces the audience (down), 90 stage right: the audience's left.
  const facing =
    item.facingDeg === undefined ? null : (item.facingDeg * Math.PI) / 180
  const across =
    left < 15 ? '-left-2' : left > 85 ? '-right-2' : 'left-0 -translate-x-1/2'
  const upDown = bottom < 20 ? 'bottom-3' : 'top-3'

  return (
    <span
      data-testid="question-ui-stage-item"
      data-highlight={item.highlight}
      className="pointer-events-none absolute size-0"
      style={{ left: `${left}%`, bottom: `${bottom}%` }}
    >
      <svg
        viewBox="0 0 22 22"
        aria-hidden="true"
        className={`absolute -top-[11px] -left-[11px] size-[22px] overflow-visible ${item.highlight ? 'text-fg' : 'text-fg-label'}`}
      >
        <StageItemShape kind={item.kind} />
        {facing !== null && (
          <line
            x1={11}
            y1={11}
            x2={11 - 10 * Math.sin(facing)}
            y2={11 + 10 * Math.cos(facing)}
            strokeWidth="1.5"
            strokeLinecap="round"
            className="stroke-current"
          />
        )}
        {item.highlight && (
          <circle
            cx={11}
            cy={11}
            r={10.5}
            fill="none"
            strokeWidth="2"
            className="stroke-primary"
          />
        )}
      </svg>
      <span
        className={`absolute ${across} ${upDown} rounded-sm bg-field px-1 text-xs whitespace-nowrap ${item.highlight ? 'font-medium text-fg' : 'text-fg-label'}`}
      >
        {item.label}
      </span>
    </span>
  )
}
