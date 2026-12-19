import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { DbInput } from './DbInput'
import { OnOffChoice } from './OnOffChoice'
import type { LayerValue, MixState } from '../../types'
import { mixValueText } from '../../utils/mixValueText'
import { paramLabel } from '../../utils/paramLabel'
import { targetLabel } from '../../utils/targetLabel'

interface OverrideRowProps {
  value: LayerValue
  /** What the default mix says for it; undefined on the default mix itself. */
  defaultValue: boolean | number | null | undefined
  mix: MixState | undefined
  canEdit: boolean
  onChange: (value: LayerValue) => void
  onRemove: () => void
}

/** One overridden setting: what (mute, fader, a send), its value, what the default says, and remove. */
export function OverrideRow({
  value,
  defaultValue,
  mix,
  canEdit,
  onChange,
  onRemove,
}: OverrideRowProps) {
  const { t } = useTranslation('mixing')
  const { target } = value
  const what =
    target.kind === 'send'
      ? t('mixes.sendTo', {
          bus: targetLabel({ kind: 'bus', number: target.bus }, mix, t),
        })
      : paramLabel(value.param, t)
  const name = `${targetLabel(target, mix, t)} · ${what}`

  return (
    <li
      data-testid="mixing-override-row"
      className="flex min-h-11 items-center gap-2 pl-2"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-fg">{what}</p>
        {defaultValue !== undefined && (
          <p className="truncate text-xs text-fg-hint">
            {t('mixes.defaultSays', {
              value:
                defaultValue === null
                  ? t('mixes.notInDefault')
                  : mixValueText(value.param, defaultValue, t),
            })}
          </p>
        )}
      </div>
      {value.param === 'on' ? (
        <OnOffChoice
          on={value.value}
          label={name}
          disabled={!canEdit}
          onChange={(on) => onChange({ ...value, param: 'on', value: on })}
        />
      ) : (
        <DbInput
          value={value.value}
          label={t('mixes.levelLabel', { name })}
          disabled={!canEdit}
          onCommit={(db) => onChange({ ...value, param: 'level', value: db })}
        />
      )}
      {canEdit && (
        <HeaderIconButton
          label={t('mixes.removeSetting', { name })}
          onClick={onRemove}
        >
          <X strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      )}
    </li>
  )
}
