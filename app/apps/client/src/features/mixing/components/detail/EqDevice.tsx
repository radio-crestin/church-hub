import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePersistedChoice } from '~/hooks/usePersistedChoice'
import { DevicePanel } from './DevicePanel'
import { EqCurve } from './EqCurve'
import { GeqEditor } from './GeqEditor'
import { ModelSettings } from './ModelSettings'
import { ParamKnob } from './ParamKnob'
import { ParamSelect } from './ParamSelect'
import type { ParamWrite } from './paramWrite'
import {
  ANALYSER_VIEWS,
  type AnalyserView,
  AnalyserViewSwitch,
} from '../../meters/components/AnalyserViewSwitch'
import { RtaSpectrum } from '../../meters/components/RtaSpectrum'
import { Spectrogram } from '../../meters/components/Spectrogram'
import { useMeterStrip } from '../../meters/context/MeterStripContext'
import type { MixParamInfo } from '../../types'
import { type Device, findParam, modelParams } from '../../utils/deviceChain'
import { bandHasGain, bandHasQ, type EqBand } from '../../utils/eqResponse'

interface EqDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

interface BandParams {
  type?: MixParamInfo
  f?: MixParamInfo
  g?: MixParamInfo
  q?: MixParamInfo
}

const numberOf = (info: MixParamInfo | undefined, fallback: number) =>
  typeof info?.value === 'number' ? info.value : fallback

/**
 * The EQ: in graphic mode (a bus or the main mix) its 31 band faders; else its curve over the live analyser (a spectrum or a spectrogram,
 * switched in its title row and remembered), a handle per band, the bands to
 * pick, and the picked band's type, frequency, gain and width.
 */
export function EqDevice({ device, disabled, onWrite }: EqDeviceProps) {
  const { t } = useTranslation('mixing')
  const [selected, setSelected] = useState(0)
  const stripId = useMeterStrip()
  const [view, setView] = usePersistedChoice<AnalyserView>(
    'mixing-eq-analyser-view',
    ANALYSER_VIEWS,
    'spectrum',
  )
  const bandParams: BandParams[] = []
  // By its frequency: a WING's middle bands are always bells, with no type to choose.
  for (let n = 1; findParam(device.params, `eq/${n}/f`); n++) {
    const at = (what: string) => findParam(device.params, `eq/${n}/${what}`)
    bandParams.push({ type: at('type'), f: at('f'), g: at('g'), q: at('q') })
  }
  const bands: EqBand[] = bandParams.map((band) => ({
    type: typeof band.type?.value === 'string' ? band.type.value : 'PEQ',
    f: numberOf(band.f, 1000),
    g: numberOf(band.g, 0),
    q: numberOf(band.q, 2),
  }))
  const mode = findParam(device.params, 'eq/mode')
  const isGraphic = mode?.value === 'GEQ' || mode?.value === 'TEQ'
  const model = modelParams(device.params)
  const eqMix = findParam(device.params, 'eq/mix')
  const geqBands = device.params.filter((info) => info.param.startsWith('geq/'))
  // Another block may have fewer bands than the one picked before.
  const shown = Math.min(selected, Math.max(0, bands.length - 1))
  const current = bandParams[shown]
  const band = bands[shown]

  const onDrag = (
    index: number,
    change: { f: number; g: number | null },
    end: boolean,
  ) => {
    const params = bandParams[index]
    if (params?.f) onWrite(params.f, change.f, end)
    if (params?.g && change.g !== null) onWrite(params.g, change.g, end)
  }

  return (
    <DevicePanel
      device={device}
      disabled={disabled}
      onWrite={onWrite}
      actions={
        stripId &&
        !isGraphic &&
        model.length === 0 && (
          <AnalyserViewSwitch
            view={view}
            onChange={setView}
            testIdPrefix="mixing-eq-view"
          />
        )
      }
    >
      <div
        className={`flex w-full flex-col gap-2 ${isGraphic && geqBands.length > 0 ? 'sm:w-auto' : 'sm:w-80'}`}
      >
        {mode && (
          <ParamSelect info={mode} disabled={disabled} onWrite={onWrite} />
        )}
        {model.length > 0 ? (
          <ModelSettings
            params={eqMix ? [...model, eqMix] : model}
            disabled={disabled}
            onWrite={onWrite}
          />
        ) : isGraphic ? (
          geqBands.length > 0 ? (
            <GeqEditor bands={geqBands} disabled={disabled} onWrite={onWrite} />
          ) : (
            <p className="text-sm text-fg-hint">{t('detail.eq.graphic')}</p>
          )
        ) : (
          <>
            <EqCurve
              bands={bands}
              selected={shown}
              disabled={disabled}
              onSelect={setSelected}
              onDrag={onDrag}
              label={t('detail.eq.curve')}
              underlay={
                stripId &&
                (view === 'spectrum' ? (
                  <RtaSpectrum
                    variant="underlay"
                    source={stripId}
                    testId="mixing-eq-rta"
                    className="absolute inset-0 h-full w-full"
                  />
                ) : (
                  <Spectrogram
                    variant="underlay"
                    source={stripId}
                    testId="mixing-eq-spectrogram"
                    className="absolute inset-0 h-full w-full overflow-hidden rounded-lg"
                  />
                ))
              }
            />
            <div
              role="group"
              aria-label={t('detail.eq.bands')}
              className="flex gap-1"
            >
              {bands.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-pressed={index === shown}
                  aria-label={t('detail.eq.band', { number: index + 1 })}
                  onClick={() => setSelected(index)}
                  data-testid={`mixing-eq-band-${index + 1}`}
                  className={`h-8 flex-1 rounded-lg text-xs font-medium tabular-nums focus:outline-none focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:h-11 ${
                    index === shown
                      ? 'bg-selected text-fg'
                      : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
                  }`}
                >
                  {index + 1}
                </button>
              ))}
            </div>
            {current && band && (
              <div className="flex items-start gap-1">
                {current.type && (
                  <div className="w-24 shrink-0">
                    <ParamSelect
                      info={current.type}
                      disabled={disabled}
                      onWrite={onWrite}
                      label={t('param.band.type')}
                    />
                  </div>
                )}
                {current.f && (
                  <ParamKnob
                    info={current.f}
                    disabled={disabled}
                    onWrite={onWrite}
                    label={t('param.band.f')}
                    bandCount={bands.length}
                  />
                )}
                {current.g && bandHasGain(band.type) && (
                  <ParamKnob
                    info={current.g}
                    disabled={disabled}
                    onWrite={onWrite}
                    label={t('param.band.g')}
                  />
                )}
                {current.q && bandHasQ(band.type) && (
                  <ParamKnob
                    info={current.q}
                    disabled={disabled}
                    onWrite={onWrite}
                    label={t('param.band.q')}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </DevicePanel>
  )
}
