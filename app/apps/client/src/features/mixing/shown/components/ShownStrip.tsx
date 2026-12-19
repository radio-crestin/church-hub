import { Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BeforeAfterText } from './BeforeAfterText'
import { KnobFace } from '../../components/controls/KnobFace'
import { FaderFace } from '../../components/strip/FaderFace'
import { MUTE_LOOK } from '../../components/strip/muteLook'
import type { StripValues } from '../../question-ui/types'
import { dbToPosition } from '../../utils/faderPosition'
import { formatDb } from '../../utils/formatDb'
import { PAN_SCALE } from '../../utils/panScale'
import { panText } from '../../utils/panText'

interface ShownStripProps {
  values: StripValues
  before?: StripValues
}

/** A strip's fader, pan and mute as a picture: the old fader cap dashed, the pan's arc from where it was. */
export function ShownStrip({ values, before }: ShownStripProps) {
  const { t } = useTranslation('mixing')
  const Icon = values.muted ? VolumeX : Volume2
  const pan = values.pan
  const db = (level: number) => `${formatDb(level)} dB`
  const mute = (muted: boolean) => t(muted ? 'shown.muted' : 'shown.on')
  return (
    <div className="flex items-stretch gap-3" data-testid="shown-strip">
      <div
        className="relative h-40 w-11 shrink-0"
        data-testid="shown-fader"
        data-level={values.level}
      >
        <FaderFace
          position={dbToPosition(values.level)}
          from={before && dbToPosition(before.level)}
        />
      </div>
      <dl className="flex min-w-0 flex-col justify-center gap-2 text-xs">
        <div>
          <dt className="text-fg-label">{t('param.level')}</dt>
          <dd className="tabular-nums text-fg">
            <BeforeAfterText
              after={db(values.level)}
              before={before && db(before.level)}
            />
          </dd>
        </div>
        {pan !== null && (
          <div className="flex items-center gap-2">
            <KnobFace
              position={PAN_SCALE.toPosition(pan)}
              from={
                before?.pan != null && before.pan !== pan
                  ? PAN_SCALE.toPosition(before.pan)
                  : undefined
              }
              className="h-8 w-8 shrink-0"
            />
            <div>
              <dt className="text-fg-label">{t('param.pan')}</dt>
              <dd className="tabular-nums text-fg">
                <BeforeAfterText
                  after={panText(pan, t)}
                  before={
                    before?.pan != null ? panText(before.pan, t) : undefined
                  }
                />
              </dd>
            </div>
          </div>
        )}
        <div>
          <dt className="sr-only">{t('param.on')}</dt>
          <dd className="flex items-center gap-2">
            <span
              data-testid="shown-mute"
              data-muted={values.muted}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2 font-medium ${
                values.muted ? MUTE_LOOK.muted : MUTE_LOOK.open
              }`}
            >
              <Icon
                strokeWidth={1.75}
                className="h-3.5 w-3.5"
                aria-hidden="true"
              />
              {mute(values.muted)}
            </span>
            {before && before.muted !== values.muted && (
              <span className="text-fg-hint">
                {t('shown.was', { value: mute(before.muted) })}
              </span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  )
}
