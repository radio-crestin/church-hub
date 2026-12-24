import { useTranslation } from 'react-i18next'

import { ImportChannels } from './ImportChannels'
import { ImportFacts } from './ImportFacts'
import { planText } from '../../utils/planText'
import type { AiMixingPlan } from '../types'

const HEADING = 'text-sm font-semibold text-fg'

/** All an import would do, before it does it: where it was read, what comes, what doesn't, and what it replaces. */
export function ImportPreview({ plan }: { plan: AiMixingPlan }) {
  const { t, i18n } = useTranslation('mixing')
  const { from, brings, replaces, left, same, blocked } = plan
  const when =
    from.modifiedAt !== null &&
    new Date(from.modifiedAt).toLocaleString(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  const replaced = replaces.channels.length

  return (
    <div className="flex flex-col gap-5" data-testid="broadcast-import-preview">
      <p className="break-words text-sm text-fg-hint">
        {from.folder
          ? t('broadcast.import.foundIn', { folder: from.folder, when })
          : t('broadcast.import.fromFiles', { files: from.files.join(', ') })}
      </p>
      {blocked && (
        <p
          role="alert"
          className="text-sm text-warning"
          data-testid="broadcast-import-blocked"
        >
          {t(`plan.aiMixing.blocked.${blocked}`)}
        </p>
      )}
      {same && (
        <p className="text-sm text-fg" data-testid="broadcast-import-same">
          {t('broadcast.import.same')}
        </p>
      )}
      <section className="flex flex-col gap-2">
        <h3 className={HEADING}>{t('broadcast.import.brings')}</h3>
        <ImportChannels channels={brings.channels} />
        <ImportFacts plan={plan} />
      </section>
      {left.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className={HEADING}>{t('broadcast.import.left')}</h3>
          <ul
            className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-fg-label marker:text-fg-hint"
            data-testid="broadcast-import-left"
          >
            {left.map(({ said, text }) => (
              <li key={text}>{planText(said, t)}</li>
            ))}
          </ul>
        </section>
      )}
      {!same && replaced > 0 && (
        <p
          className="text-sm text-fg-label"
          data-testid="broadcast-import-replaces"
        >
          {t('broadcast.import.replaces', { count: replaced })}
        </p>
      )}
    </div>
  )
}
