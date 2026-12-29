import { useTranslation } from 'react-i18next'

import { ConsoleChoice } from './ConsoleChoice'
import type { ParamWrite } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'
import { choiceLabel } from '../../utils/choiceLabel'
import { SOURCE_COUNTS } from '../../utils/sourceCounts'
import { sourceNumberLabel } from '../../utils/sourceNumberLabel'

interface WingRoutingRowProps {
  /** "Output 3", "USB 12". */
  name: string
  /** Which kind of source it carries, and which one of it. */
  group: MixParamInfo | undefined
  number: MixParamInfo | undefined
  /** Who in Church Hub relies on it. */
  usedBy: string[]
  disabled: boolean
  onWrite: ParamWrite
}

/** One of a WING's outs: what it carries, picked in two steps, and who in Church Hub relies on it. */
export function WingRoutingRow({
  name,
  group,
  number,
  usedBy,
  disabled,
  onWrite,
}: WingRoutingRowProps) {
  const { t } = useTranslation('mixing')
  const from = typeof group?.value === 'string' ? group.value : 'OFF'
  const now = Number(number?.value) || 0
  const count = from === 'OFF' ? 0 : Math.max(SOURCE_COUNTS[from] ?? 0, now)
  return (
    <li className="grid grid-cols-2 items-center gap-x-2 gap-y-1 py-2 sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,11rem)]">
      <span className="col-span-2 truncate text-sm text-fg sm:col-span-1">
        {name}
      </span>
      {group?.type.kind === 'enum' ? (
        <ConsoleChoice
          info={group}
          options={group.type.values.map((value) => ({
            value,
            label: choiceLabel(group.param, value, t),
          }))}
          label={t('routingFx.routing.sourceOf', { name })}
          help={t('routingFx.routing.sourceHelp', { name })}
          disabled={disabled}
          onWrite={onWrite}
        />
      ) : (
        <span className="text-sm text-fg-hint">—</span>
      )}
      {number && count > 0 && (
        <ConsoleChoice
          info={number}
          options={Array.from({ length: count }, (_, i) => ({
            value: i + 1,
            label: sourceNumberLabel(from, i + 1, t),
          }))}
          label={t('routingFx.routing.whichOf', { name })}
          help={t('routingFx.routing.sourceHelp', { name })}
          disabled={disabled}
          onWrite={onWrite}
        />
      )}
      {usedBy.length > 0 && (
        <p
          data-testid="mixing-routing-used-by"
          className="col-span-2 text-xs text-fg-hint sm:col-span-2 sm:col-start-2"
        >
          {t('routingFx.routing.usedBy', { who: usedBy.join('; ') })}
        </p>
      )}
    </li>
  )
}
