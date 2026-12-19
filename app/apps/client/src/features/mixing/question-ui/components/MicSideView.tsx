import { useTranslation } from 'react-i18next'

import { AngleArc } from './AngleArc'
import { DiagramText } from './DiagramText'
import { MIC_GLYPH_LENGTH, MIC_PATTERN_RADIUS, MicGlyph } from './MicGlyph'
import { SourceSide } from './SourceSide'
import type { MicPlacementUi } from '../types'
import { pointAt } from '../utils/arcPath'
import { fitViewBox } from '../utils/fitViewBox'
import { formatQuantity } from '../utils/formatQuantity'
import { horizontalDistanceCm } from '../utils/horizontalDistanceCm'
import { micHeightsCm } from '../utils/micHeightsCm'
import { MIC_SOURCE_SHAPES } from '../utils/micSourceShapes'

const WIDTH = 240
const HEIGHT = 200
const PAD = 14
const MIN_GAP = 14
const MIN_SOURCE = 22
const MAX_SCALE = 6
const LABEL_ROOM = 48

interface MicSideViewProps {
  ui: MicPlacementUi
  /** The source's name, for screen readers. */
  sourceName: string
}

/**
 * The mic from the side: the floor, the source at its height on the left,
 * the mic on the right at its own height, tilted up or down.
 */
export function MicSideView({ ui, sourceName }: MicSideViewProps) {
  const { t, i18n } = useTranslation('questionUi')
  const format = (value: number, unit: string) =>
    formatQuantity(value, unit, i18n.language)
  const shape = MIC_SOURCE_SHAPES[ui.source]
  const heights = micHeightsCm(ui)
  const level = horizontalDistanceCm(
    ui.distanceCm,
    heights.mic - heights.source,
  )
  const highest = Math.max(
    heights.source + shape.tallCm / 2,
    shape.tallCm,
    heights.mic,
    1,
  )
  const scale = Math.min(
    MAX_SCALE,
    (WIDTH - 2 * PAD - MIC_GLYPH_LENGTH - LABEL_ROOM) /
      (shape.depthCm + level || 1),
    (HEIGHT - 2 * PAD - MIC_PATTERN_RADIUS) / highest,
  )
  const grow = Math.max(
    1,
    MIN_SOURCE / (Math.max(shape.depthCm, shape.tallCm) * scale),
  )
  const width = shape.depthCm * scale * grow
  const tall = shape.tallCm * scale * grow
  const aimY = -heights.source * scale
  const micX = Math.max(MIN_GAP, level * scale)
  const micY = -heights.mic * scale
  const tilted = ui.tiltDeg !== 0
  const angle = format(Math.abs(ui.tiltDeg), '°')
  const axisEnd = pointAt(
    micX,
    micY,
    Math.max(micX * 1.5, 40),
    180 + ui.tiltDeg,
  )
  const minX = -width - 12
  const maxX = micX + MIC_GLYPH_LENGTH + LABEL_ROOM
  const viewBox = fitViewBox(
    {
      minX,
      maxX,
      minY: Math.min(micY - MIC_PATTERN_RADIUS, aimY - tall / 2, -tall),
      maxY: 4,
    },
    WIDTH,
    HEIGHT,
    PAD,
  )

  return (
    <svg
      viewBox={viewBox}
      role="img"
      aria-label={t('mic.sideAria', {
        source: sourceName,
        height: format(heights.mic, 'cm'),
        sourceHeight: format(heights.source, 'cm'),
        tilt:
          ui.tiltDeg === 0
            ? t('mic.tilt.level')
            : t(ui.tiltDeg > 0 ? 'mic.tilt.up' : 'mic.tilt.down', { angle }),
      })}
      data-testid="question-ui-mic-side"
      className="block w-full select-none"
    >
      <line
        x1={minX - 200}
        x2={maxX + 200}
        y1={0}
        y2={0}
        strokeWidth="1.5"
        className="stroke-fg-label"
      />
      <SourceSide shape={shape.side} width={width} tall={tall} aimY={aimY} />
      <line
        x1={micX}
        y1={micY}
        x2={axisEnd.x}
        y2={axisEnd.y}
        strokeWidth="1"
        strokeDasharray="4 3"
        className="stroke-fg-hint"
      />
      {tilted && (
        <line
          x1={micX}
          y1={micY}
          x2={micX - 36}
          y2={micY}
          strokeWidth="1"
          className="stroke-fg-label"
        />
      )}
      <line
        x1={micX + 10}
        x2={micX + 10}
        y1={0}
        y2={micY}
        strokeWidth="1"
        strokeDasharray="2 2"
        className="stroke-fg-label"
      />
      <MicGlyph
        x={micX}
        y={micY}
        rotateDeg={-90 + ui.tiltDeg}
        pattern={ui.mic.pattern}
      />
      {tilted && (
        <AngleArc
          cx={micX}
          cy={micY}
          fromDeg={180}
          toDeg={180 + ui.tiltDeg}
          label={angle}
        />
      )}
      <DiagramText x={micX + 16} y={micY / 2 + 4}>
        {format(heights.mic, 'cm')}
      </DiagramText>
    </svg>
  )
}
