import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { StageItemMarker } from './StageItemMarker'
import type { StagePositionUi } from '../types'
import { formatQuantity } from '../utils/formatQuantity'
import { stageSpotText } from '../utils/stageSpotText'

interface StagePositionViewProps {
  ui: StagePositionUi
  disabled?: boolean
  /** The spot chosen, as its text, or null while there is none. */
  answer: string | null
  onAnswer?: (answer: string | null) => void
}

/** How far an arrow key moves the chosen spot, in metres. */
const KEY_STEP = 0.25

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, KEY_STEP],
  ArrowDown: [0, -KEY_STEP],
}

/**
 * Who and what stands where, seen from above with the audience at the
 * bottom. With `pick`, the person taps a spot (or moves one from the centre
 * with the arrow keys) and that spot, in metres from the left and the front
 * edge, is the answer.
 */
export function StagePositionView({
  ui,
  disabled,
  answer,
  onAnswer,
}: StagePositionViewProps) {
  const { t, i18n } = useTranslation('questionUi')
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null)
  const canPick = ui.pick && !disabled && Boolean(onAnswer)
  const metres = (value: number) => formatQuantity(value, 'm', i18n.language)
  const spotText = (at: { x: number; y: number }) =>
    stageSpotText(at, t, i18n.language)
  // The marker shows the answer the question holds, never a stale one.
  const shownSpot = spot && answer === spotText(spot) ? spot : null
  const grid =
    Math.max(ui.widthM, ui.depthM) > 25
      ? 5
      : Math.max(ui.widthM, ui.depthM) > 12
        ? 2
        : 1

  const choose = (at: { x: number; y: number }) => {
    const next = {
      x: Math.max(0, Math.min(ui.widthM, at.x)),
      y: Math.max(0, Math.min(ui.depthM, at.y)),
    }
    setSpot(next)
    onAnswer?.(spotText(next))
  }

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    // Enter or Space: the spot as it is, the centre to start with.
    if (event.detail === 0) {
      choose(shownSpot ?? { x: ui.widthM / 2, y: ui.depthM / 2 })
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    choose({
      x: ((event.clientX - rect.left) / rect.width) * ui.widthM,
      y: ((rect.bottom - event.clientY) / rect.height) * ui.depthM,
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = ARROWS[event.key]
    if (!step) return
    event.preventDefault()
    const from = shownSpot ?? { x: ui.widthM / 2, y: ui.depthM / 2 }
    choose({
      x: shownSpot ? from.x + step[0] : from.x,
      y: shownSpot ? from.y + step[1] : from.y,
    })
  }

  const drawing: ReactNode = (
    <>
      <svg
        viewBox={`0 0 ${ui.widthM} ${ui.depthM}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 size-full"
      >
        {Array.from(
          { length: Math.floor(ui.widthM / grid) },
          (_, i) => (i + 1) * grid,
        )
          .filter((x) => x < ui.widthM)
          .map((x) => (
            <line
              key={`x${x}`}
              x1={x}
              x2={x}
              y1={0}
              y2={ui.depthM}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              className="stroke-line"
            />
          ))}
        {Array.from(
          { length: Math.floor(ui.depthM / grid) },
          (_, i) => (i + 1) * grid,
        )
          .filter((y) => y < ui.depthM)
          .map((y) => (
            <line
              key={`y${y}`}
              x1={0}
              x2={ui.widthM}
              y1={y}
              y2={y}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              className="stroke-line"
            />
          ))}
      </svg>
      {/* The stage's front edge, toward the audience. */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 -bottom-px h-0.5 bg-fg-label"
      />
      {ui.items.map((item, index) => (
        <StageItemMarker
          key={`${item.label}-${index}`}
          item={item}
          widthM={ui.widthM}
          depthM={ui.depthM}
        />
      ))}
      {shownSpot && (
        <span
          data-testid="question-ui-stage-pick"
          className="pointer-events-none absolute size-0"
          style={{
            left: `${(shownSpot.x / ui.widthM) * 100}%`,
            bottom: `${(shownSpot.y / ui.depthM) * 100}%`,
          }}
        >
          <span className="absolute -top-2 -left-2 size-4 rounded-full border-2 border-panel bg-primary" />
        </span>
      )}
    </>
  )
  const stageClass =
    'relative block min-h-24 w-full rounded-t-lg border border-line bg-field'
  const aspectRatio = `${ui.widthM} / ${ui.depthM}`

  return (
    <div
      data-testid="question-ui-stage-position"
      className="flex flex-col gap-2"
    >
      <p className="text-xs text-fg-hint">
        {t('stage.size', {
          width: metres(ui.widthM),
          depth: metres(ui.depthM),
        })}
      </p>
      <div className="px-2 pt-3">
        {canPick ? (
          <button
            type="button"
            aria-label={t('stage.pickLabel')}
            data-testid="question-ui-stage-area"
            onClick={onClick}
            onKeyDown={onKeyDown}
            style={{ aspectRatio }}
            className={`${stageClass} cursor-crosshair touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-focus`}
          >
            {drawing}
          </button>
        ) : (
          <div
            data-testid="question-ui-stage-area"
            style={{ aspectRatio }}
            className={stageClass}
          >
            {drawing}
          </div>
        )}
        <p className="mt-1 text-center text-xs text-fg-hint">
          {t('stage.audience')}
        </p>
      </div>
      <ul className="sr-only">
        {ui.items.map((item, index) => (
          <li key={`${item.label}-${index}`}>
            {t('stage.item', { label: item.label, spot: spotText(item) })}
          </li>
        ))}
      </ul>
      {ui.pick && (
        <p
          aria-live="polite"
          className={
            answer
              ? 'text-sm text-fg-body tabular-nums'
              : 'text-xs text-fg-hint'
          }
        >
          {answer
            ? t('stage.picked', { spot: answer })
            : canPick && t('stage.pickHint')}
        </p>
      )}
    </div>
  )
}
