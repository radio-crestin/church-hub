import { useTranslation } from 'react-i18next'

import { AngleArc } from './AngleArc'
import { DiagramText } from './DiagramText'
import { MIC_GLYPH_LENGTH, MIC_PATTERN_RADIUS, MicGlyph } from './MicGlyph'
import { SourceTop } from './SourceTop'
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
/** A few cm still reads as a gap. */
const MIN_GAP = 14
const MIN_SOURCE = 28
const MAX_SCALE = 6
const LABEL_ROOM = 48

interface MicTopViewProps {
  ui: MicPlacementUi
  /** The source's name, for screen readers. */
  sourceName: string
}

/**
 * The mic from above: the source at the top, the mic below it at its
 * distance and sideways offset, turned by its angle off the source's axis.
 */
export function MicTopView({ ui, sourceName }: MicTopViewProps) {
  const { t, i18n } = useTranslation('questionUi')
  const format = (value: number, unit: string) =>
    formatQuantity(value, unit, i18n.language)
  const shape = MIC_SOURCE_SHAPES[ui.source]
  const heights = micHeightsCm(ui)
  const level = horizontalDistanceCm(
    ui.distanceCm,
    heights.mic - heights.source,
  )
  const reach = Math.max(shape.widthCm / 2, Math.abs(ui.offsetCm), 1)
  const scale = Math.min(
    MAX_SCALE,
    (WIDTH - 2 * (PAD + MIC_PATTERN_RADIUS)) / (2 * reach),
    (HEIGHT - 2 * PAD - MIC_GLYPH_LENGTH) / (shape.depthCm + level || 1),
  )
  const grow = Math.max(1, MIN_SOURCE / (shape.widthCm * scale))
  const width = shape.widthCm * scale * grow
  const depth = shape.depthCm * scale * grow
  const micX = ui.offsetCm * scale * grow
  const micY = depth + Math.max(MIN_GAP, level * scale)
  const turned = ui.offAxisDeg !== 0
  // The distance's label goes on the side the angle isn't.
  const labelLeft = ui.offAxisDeg > 0
  const axisEnd = pointAt(
    micX,
    micY,
    Math.max((micY - depth) * 1.5, 40),
    -90 + ui.offAxisDeg,
  )
  const angle = format(Math.abs(ui.offAxisDeg), '°')
  const offset = format(Math.abs(ui.offsetCm), 'cm')
  const viewBox = fitViewBox(
    {
      minX: Math.min(
        -width / 2,
        micX - MIC_PATTERN_RADIUS - (labelLeft ? LABEL_ROOM : 0),
      ),
      maxX: Math.max(
        width / 2,
        micX + MIC_PATTERN_RADIUS + (labelLeft ? 0 : LABEL_ROOM),
      ),
      minY: 0,
      maxY: micY + Math.max(MIC_GLYPH_LENGTH, MIC_PATTERN_RADIUS),
    },
    WIDTH,
    HEIGHT,
    PAD,
  )

  return (
    <svg
      viewBox={viewBox}
      role="img"
      aria-label={t('mic.topAria', {
        source: sourceName,
        distance: format(ui.distanceCm, 'cm'),
        angle:
          ui.offAxisDeg === 0
            ? t('mic.angle.straight')
            : t(ui.offAxisDeg > 0 ? 'mic.angle.right' : 'mic.angle.left', {
                angle,
              }),
        offset:
          ui.offsetCm === 0
            ? t('mic.offset.center')
            : t(ui.offsetCm > 0 ? 'mic.offset.right' : 'mic.offset.left', {
                offset,
              }),
      })}
      data-testid="question-ui-mic-top"
      className="block w-full select-none"
    >
      <SourceTop shape={shape.top} width={width} depth={depth} />
      {turned && (
        <line
          x1={micX}
          y1={micY}
          x2={axisEnd.x}
          y2={axisEnd.y}
          strokeWidth="1"
          strokeDasharray="4 3"
          className="stroke-fg-hint"
        />
      )}
      <line
        x1={micX}
        y1={micY}
        x2={micX}
        y2={depth}
        strokeWidth="1"
        strokeDasharray={turned ? undefined : '4 3'}
        className="stroke-fg-label"
      />
      <line
        x1={micX - 4}
        x2={micX + 4}
        y1={depth}
        y2={depth}
        strokeWidth="1"
        className="stroke-fg-label"
      />
      <MicGlyph
        x={micX}
        y={micY}
        rotateDeg={ui.offAxisDeg}
        pattern={ui.mic.pattern}
      />
      {turned && (
        <AngleArc
          cx={micX}
          cy={micY}
          fromDeg={-90}
          toDeg={-90 + ui.offAxisDeg}
          label={angle}
        />
      )}
      <DiagramText
        x={micX + (labelLeft ? -8 : 8)}
        y={(depth + micY) / 2 + 4}
        anchor={labelLeft ? 'end' : 'start'}
      >
        {format(ui.distanceCm, 'cm')}
      </DiagramText>
    </svg>
  )
}
