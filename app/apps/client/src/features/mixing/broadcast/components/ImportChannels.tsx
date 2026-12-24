import { useTranslation } from 'react-i18next'

import { useHostFxEffects } from '../../hostfx/hooks/useHostFxEffects'
import type { MixSummary } from '../types'

/** The channels an import brings: each by its name, its USB input and its effects in order. */
export function ImportChannels({ channels }: Pick<MixSummary, 'channels'>) {
  const { t } = useTranslation('mixing')
  const { data: catalog } = useHostFxEffects()
  const effectName = (id: string) =>
    catalog?.effects.find((e) => e.id === id)?.name ?? id
  return (
    <div className="rounded-lg border border-line">
      <p className="border-b border-line px-3 py-2 text-sm font-medium text-fg">
        {t('broadcast.import.channels', { count: channels.length })}
      </p>
      <ul
        className="max-h-60 overflow-y-auto scrollbar-thin"
        data-testid="broadcast-import-channels"
        tabIndex={0}
      >
        {channels.map(({ name, source, effects }) => (
          <li
            key={name}
            className="grid grid-cols-[minmax(0,2fr)_4rem_minmax(0,3fr)] items-baseline gap-x-3 px-3 py-1.5 text-sm"
          >
            <span className="truncate text-fg" data-tooltip={name}>
              {name}
            </span>
            <span className="whitespace-nowrap tabular-nums text-fg-hint">
              {t('broadcast.import.usb', { n: source })}
            </span>
            <span className="text-fg-label">
              {effects.map(effectName).join(', ') ||
                t('broadcast.import.noEffects')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
