import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { OutputStatus } from '../types'

type ObsState = NonNullable<OutputStatus['obs']>

/** The Media Sources Church Hub keeps in OBS (there or missing, muted or heard), and other sound OBS also plays. */
export function ObsInputs({ obs }: { obs: ObsState }) {
  const { t } = useTranslation('mixing')
  return (
    <div className="mt-5 flex flex-col gap-2" data-testid="broadcast-obs">
      <h3 className="text-xs font-medium text-fg-label">
        {t('broadcast.output.obsInputs')}
      </h3>
      <ul className="flex flex-col gap-1">
        {obs.inputs.map((input) => (
          <li
            key={input.name}
            className="flex min-h-9 items-center justify-between gap-3 rounded-lg bg-field px-3 text-sm"
          >
            <span className="truncate text-fg">{input.name}</span>
            <span className={input.exists ? 'text-fg-hint' : 'text-warning'}>
              {!input.exists
                ? t('broadcast.output.missing')
                : input.muted
                  ? t('broadcast.output.muted')
                  : t('broadcast.output.heard')}
            </span>
          </li>
        ))}
      </ul>
      {obs.otherAudio.length > 0 && (
        <p
          className="flex items-start gap-2 text-sm text-warning"
          data-testid="broadcast-double-audio"
        >
          <TriangleAlert
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          {t('broadcast.output.doubleAudio', {
            inputs: obs.otherAudio.join(', '),
          })}
        </p>
      )}
    </div>
  )
}
