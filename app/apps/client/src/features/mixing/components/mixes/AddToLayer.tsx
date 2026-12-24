import { Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { SectionHeader } from '~/ui/page'
import { LayerName } from './LayerName'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { captureDefaultMix } from '../../service/captureDefaultMix'
import type {
  LayerRef,
  LayerValue,
  MixLayer,
  MixState,
  MixStrip,
} from '../../types'
import { consoleMutes } from '../../utils/consoleMutes'
import { consoleValue } from '../../utils/consoleValue'
import { differencesFromDefault } from '../../utils/differencesFromDefault'
import { mergeMixValues } from '../../utils/mergeMixValues'
import { mixValueKey } from '../../utils/mixValueKey'
import { paramLabel } from '../../utils/paramLabel'
import { stripNumberLabel } from '../../utils/stripNumberLabel'
import { stripTarget } from '../../utils/stripTarget'
import { MixingNotice } from '../MixingNotice'

interface AddToLayerProps {
  layer: LayerRef
  values: LayerValue[]
  defaultMix: MixLayer | undefined
  affectsRoom: boolean
  mix: MixState | undefined
  canEdit: boolean
  onChange: (values: LayerValue[]) => void
}

/** A strip's mute or fader as the mixer has it now. */
function fromConsole(
  strip: MixStrip,
  param: LayerValue['param'],
  mix: MixState,
) {
  const draft = { target: stripTarget(strip), param, value: true } as LayerValue
  return {
    ...draft,
    value: consoleValue(draft, mix) ?? draft.value,
  } as LayerValue
}

/**
 * Chooses what a layer sets, from the mixer as it is now: the mutes, what
 * differs from the default, or one strip's mute or fader at a time.
 */
export function AddToLayer({
  layer,
  values,
  defaultMix,
  affectsRoom,
  mix,
  canEdit,
  onChange,
}: AddToLayerProps) {
  const { t } = useTranslation('mixing')
  const [showsAll, setShowsAll] = useState(false)
  const capture = useMixingMutation(captureDefaultMix)
  const isDefault = layer.scope === 'default'
  const taken = new Set(values.map(mixValueKey))
  const add = (more: LayerValue[]) => onChange(mergeMixValues(values, more))
  const differences = differencesFromDefault(defaultMix, mix)

  const strips = mix ? [...mix.channels, ...mix.buses, mix.main] : []
  const named = strips.filter(
    (strip) => strip.kind === 'main' || strip.name.trim(),
  )
  const listed = showsAll || named.length <= 1 ? strips : named

  return (
    <section className="flex min-h-0 flex-col gap-3 rounded-xl border border-line bg-panel p-4 lg:overflow-y-auto scrollbar-thin">
      <SectionHeader
        title={<LayerName layer={layer} />}
        description={
          <>
            {t(`mixes.scopeHint.${layer.scope}`)}
            {affectsRoom && (
              <span className="mt-1 block text-fg-label">
                {t('mixes.affectsRoom')}
              </span>
            )}
          </>
        }
      />
      {!mix && <MixingNotice>{t('mixes.needsMixer')}</MixingNotice>}
      {canEdit && mix && (
        <>
          <div className="flex flex-wrap gap-2">
            {isDefault && (
              <Button
                size="sm"
                disabled={capture.isPending}
                onClick={() => capture.mutate(undefined)}
                data-testid="mixing-capture-default"
              >
                {t('mixes.capture')}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => add(consoleMutes(mix))}
              data-testid="mixing-add-mutes"
            >
              {t('mixes.addMutes')}
            </Button>
            {!isDefault && (
              <Button
                variant="secondary"
                size="sm"
                disabled={differences.length === 0}
                data-tooltip={
                  differences.length === 0
                    ? t('mixes.noDifferences')
                    : undefined
                }
                onClick={() => add(differences)}
                data-testid="mixing-add-differences"
              >
                {t('mixes.addDifferences')}
              </Button>
            )}
          </div>
          <div>
            <h4 className="pb-1 text-sm font-medium text-fg">
              {t('mixes.addOne')}
            </h4>
            <ul data-testid="mixing-add-strips">
              {listed.map((strip) => {
                const place = stripNumberLabel(strip, t)
                const name =
                  strip.name && strip.name !== place ? strip.name : place
                return (
                  <li
                    key={strip.id}
                    data-testid={`mixing-add-${strip.id}`}
                    className="flex min-h-11 items-center gap-2 border-b border-line last:border-b-0"
                  >
                    <p className="min-w-0 flex-1 truncate text-sm text-fg">
                      {name}
                      {name !== place && (
                        <span className="text-fg-hint"> · {place}</span>
                      )}
                    </p>
                    {(['on', 'level'] as const).map((param) => {
                      const value = fromConsole(strip, param, mix)
                      const isTaken = taken.has(mixValueKey(value))
                      return (
                        <Button
                          key={param}
                          variant={isTaken ? 'ghost' : 'secondary'}
                          size="sm"
                          disabled={isTaken}
                          aria-label={t('mixes.addParamLabel', {
                            name,
                            what: paramLabel(param, t),
                          })}
                          onClick={() => add([value])}
                        >
                          {isTaken && (
                            <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                          )}
                          {paramLabel(param, t)}
                        </Button>
                      )
                    })}
                  </li>
                )
              })}
            </ul>
            {named.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-1"
                onClick={() => setShowsAll(!showsAll)}
              >
                {showsAll ? t('mixes.showNamed') : t('mixes.showAll')}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
