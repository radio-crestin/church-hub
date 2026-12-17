import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { LayerName } from './LayerName'
import { OverrideRow } from './OverrideRow'
import type { LayerRef, LayerValue, MixLayer, MixState } from '../../types'
import { groupByStrip } from '../../utils/groupByStrip'
import { mixValueKey } from '../../utils/mixValueKey'
import { targetLabel } from '../../utils/targetLabel'

interface OverridesPanelProps {
  layer: LayerRef
  values: LayerValue[]
  /** The default mix, to compare an override with; undefined while the default itself is shown. */
  defaultMix: MixLayer | undefined
  mix: MixState | undefined
  canEdit: boolean
  onChange: (values: LayerValue[]) => void
}

/**
 * Exactly what a scene or song overrides (or what the default mix sets),
 * under each channel, each with what the default says and remove.
 */
export function OverridesPanel({
  layer,
  values,
  defaultMix,
  mix,
  canEdit,
  onChange,
}: OverridesPanelProps) {
  const { t } = useTranslation('mixing')
  const isDefault = layer.scope === 'default'
  const defaults = new Map(
    (defaultMix?.values ?? []).map((value) => [
      mixValueKey(value),
      value.value,
    ]),
  )
  const replace = (next: LayerValue) =>
    onChange(
      values.map((value) =>
        mixValueKey(value) === mixValueKey(next) ? next : value,
      ),
    )
  const remove = (gone: LayerValue) =>
    onChange(values.filter((value) => mixValueKey(value) !== mixValueKey(gone)))

  return (
    <aside
      aria-labelledby="mixing-overrides-title"
      data-testid="mixing-overrides"
      className="flex min-h-0 flex-col rounded-xl border border-line bg-panel"
    >
      <div className="shrink-0 border-b border-line px-3 py-2.5">
        <h3
          id="mixing-overrides-title"
          className="text-base font-semibold text-fg"
        >
          {isDefault ? t('mixes.panel.defaultTitle') : t('mixes.panel.title')}
        </h3>
        <p className="truncate text-xs text-fg-hint">
          <LayerName layer={layer} />
        </p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 scrollbar-thin">
        {values.length === 0 ? (
          <p
            data-testid="mixing-overrides-empty"
            className="text-sm text-fg-hint"
          >
            {t(`mixes.panel.empty.${layer.scope}`)}
          </p>
        ) : (
          groupByStrip(values).map((group) => (
            <section
              key={group.id}
              aria-label={targetLabel(group.target, mix, t)}
            >
              <h4 className="truncate px-2 text-sm font-medium text-fg">
                {targetLabel(group.target, mix, t)}
              </h4>
              <ul>
                {group.values.map((value) => (
                  <OverrideRow
                    key={mixValueKey(value)}
                    value={value}
                    defaultValue={
                      isDefault
                        ? undefined
                        : (defaults.get(mixValueKey(value)) ?? null)
                    }
                    mix={mix}
                    canEdit={canEdit}
                    onChange={replace}
                    onRemove={() => remove(value)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
      {canEdit && !isDefault && values.length > 0 && (
        <div className="shrink-0 border-t border-line p-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange([])}
            data-testid="mixing-remove-layer"
          >
            {t('mixes.remove')}
          </Button>
        </div>
      )}
    </aside>
  )
}
