import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { SectionHeader } from '~/ui/page'
import { AddSettingRow } from './AddSettingRow'
import { LayerName } from './LayerName'
import { MixValueRow } from './MixValueRow'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { captureDefaultMix } from '../../service/captureDefaultMix'
import { deleteMixLayer } from '../../service/deleteMixLayer'
import { saveMixLayer } from '../../service/saveMixLayer'
import type { LayerRef, MixState, MixValue } from '../../types'
import { mixValueKey } from '../../utils/mixValueKey'

interface LayerEditorProps {
  layer: LayerRef
  /** Its saved settings; null for an override not saved yet, or a default never set. */
  saved: MixValue[] | null
  /** Where a new override starts from. */
  draft: MixValue[]
  affectsRoom: boolean
  mix: MixState | undefined
  /** These settings as the mixer has them now, with what it changed from the default. */
  fromConsole: (values: MixValue[]) => MixValue[]
  canEdit: boolean
  /** A new override was dropped, or a saved one removed. */
  onClosed: () => void
}

/**
 * One layer's settings, each editable, with Save: the default mix (and
 * "Save the current mixer as default"), or an override (and Remove).
 */
export function LayerEditor({
  layer,
  saved,
  draft,
  affectsRoom,
  mix,
  fromConsole,
  canEdit,
  onClosed,
}: LayerEditorProps) {
  const { t } = useTranslation('mixing')
  const [values, setValues] = useState<MixValue[]>(saved ?? draft)
  const save = useMixingMutation((next: MixValue[]) =>
    saveMixLayer(layer, next),
  )
  const remove = useMixingMutation(() => deleteMixLayer(layer))
  const capture = useMixingMutation(captureDefaultMix)
  const isDefault = layer.scope === 'default'
  const isNew = saved === null
  const isDirty = isNew || JSON.stringify(values) !== JSON.stringify(saved)
  const busy = save.isPending || remove.isPending || capture.isPending

  const replace = (index: number, value: MixValue) =>
    setValues(values.map((current, i) => (i === index ? value : current)))
  const add = (value: MixValue) =>
    setValues([
      ...values.filter(
        (current) => mixValueKey(current) !== mixValueKey(value),
      ),
      value,
    ])

  if (isDefault && isNew && values.length === 0) {
    return (
      <SectionHeader
        title={t('mixes.default')}
        description={t('mixes.defaultUnset')}
        actions={
          canEdit && (
            <Button
              size="sm"
              disabled={!mix || busy}
              onClick={() => capture.mutate(undefined)}
              data-testid="mixing-capture-default"
            >
              {t('mixes.capture')}
            </Button>
          )
        }
      />
    )
  }

  return (
    <div data-testid="mixing-layer-editor" className="flex flex-col">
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
        actions={
          canEdit && (
            <>
              {isDefault ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!mix || busy}
                  onClick={() => capture.mutate(undefined)}
                  data-testid="mixing-capture-default"
                >
                  {t('mixes.capture')}
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!mix || busy}
                  onClick={() => setValues(fromConsole(values))}
                  data-testid="mixing-take-console"
                >
                  {t('mixes.takeConsole')}
                </Button>
              )}
              {!isDefault && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    isNew
                      ? onClosed()
                      : // The list re-reads and remounts this editor before a
                        // mutate() callback could run: wait on the promise
                        // (a refusal is already said in a toast).
                        remove.mutateAsync(undefined).then(onClosed, () => {})
                  }
                  data-testid="mixing-remove-layer"
                >
                  {isNew ? t('mixes.cancel') : t('mixes.remove')}
                </Button>
              )}
            </>
          )
        }
      />
      {values.length === 0 ? (
        <p className="text-sm text-fg-hint">{t('mixes.noSettings')}</p>
      ) : (
        <ul>
          {values.map((value, index) => (
            <MixValueRow
              key={mixValueKey(value)}
              value={value}
              mix={mix}
              disabled={!canEdit}
              onChange={(next) => replace(index, next)}
              onRemove={() => setValues(values.filter((_, i) => i !== index))}
            />
          ))}
        </ul>
      )}
      {canEdit && mix && <AddSettingRow mix={mix} onAdd={add} />}
      {canEdit && (
        <div className="mt-4 flex items-center gap-2">
          <Button
            size="sm"
            disabled={!isDirty || values.length === 0 || busy}
            onClick={() => save.mutate(values)}
            data-testid="mixing-save-layer"
          >
            {t('mixes.save')}
          </Button>
          {isDirty && !isNew && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => setValues(saved ?? [])}
            >
              {t('mixes.discard')}
            </Button>
          )}
          {values.length === 0 && (
            <span className="text-xs text-fg-hint">
              {t('mixes.needsSetting')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
