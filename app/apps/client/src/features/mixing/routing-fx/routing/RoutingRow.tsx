import { useTranslation } from 'react-i18next'

import { ConsoleChoice } from './ConsoleChoice'
import { mainOutOptions, sourceOptions, tapOptions } from './routingOptions'
import type { ParamWrite } from '../../components/detail/paramWrite'
import type { MixParamInfo, MixState } from '../../types'

interface RoutingRowProps {
  /** "Aux 1", "USB 3". */
  name: string
  source: MixParamInfo | undefined
  tap?: MixParamInfo
  /** The main and phones outs: LR, the solo bus or a USB pair, no tap. */
  main?: boolean
  /** Who in Church Hub relies on it. */
  usedBy: string[]
  mix: MixState | undefined
  disabled: boolean
  onWrite: ParamWrite
}

/** One out or USB send: its name, what it carries and where it taps it, and who in Church Hub relies on it. */
export function RoutingRow({
  name,
  source,
  tap,
  main,
  usedBy,
  mix,
  disabled,
  onWrite,
}: RoutingRowProps) {
  const { t } = useTranslation('mixing')
  const tapValue = typeof tap?.value === 'string' ? tap.value : undefined
  return (
    <li className="grid grid-cols-2 items-center gap-x-2 gap-y-1 py-2 sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,11rem)]">
      <span className="col-span-2 truncate text-sm text-fg sm:col-span-1">
        {name}
      </span>
      {source ? (
        <div className={main ? 'col-span-2' : undefined}>
          <ConsoleChoice
            info={source}
            options={
              main
                ? mainOutOptions(source, t)
                : sourceOptions(source, tapValue, mix, t)
            }
            label={t('routingFx.routing.sourceOf', { name })}
            help={t('routingFx.routing.sourceHelp', { name })}
            disabled={disabled}
            onWrite={onWrite}
          />
        </div>
      ) : (
        <span className="text-sm text-fg-hint">—</span>
      )}
      {tap && (
        <ConsoleChoice
          info={tap}
          options={tapOptions(tap, t)}
          label={t('routingFx.routing.tapOf', { name })}
          help={t('routingFx.routing.tapHelp')}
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
