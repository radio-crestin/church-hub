import { useTranslation } from 'react-i18next'

import { mixValueKey } from '~/features/mixing/utils/mixValueKey'
import type { MixPreview } from '../../../types'
import type { SentenceContext } from '../../../utils/sentenceContext'
import { settingValue } from '../../../utils/settingValue'
import { SettingLabel } from '../../SettingLabel'

interface PreviewListProps {
  preview: MixPreview
  /** How many settings the automation has: the mixer may lack some. */
  asked: number
  context: SentenceContext
}

/** Each setting that would change on the mixer now, from what it is to what it would be. */
export function PreviewList({ preview, asked, context }: PreviewListProps) {
  const { t } = useTranslation('automations')
  const changing = preview.values.filter(({ changes }) => changes)
  const missing = asked - preview.values.length
  return (
    <>
      {changing.length === 0 ? (
        <p className="mt-1 text-sm text-fg-hint">{t('editor.check.same')}</p>
      ) : (
        <ul className="mt-1" data-testid="automation-preview">
          {changing.map((change) => (
            <li
              key={mixValueKey(change)}
              className="flex flex-wrap items-center gap-x-2 border-b border-line py-2 text-sm last:border-b-0"
            >
              <span className="min-w-0 flex-1 basis-32 break-words">
                <SettingLabel setting={change} context={context} />
              </span>
              <span className="tabular-nums text-fg-hint">
                {settingValue(change.param, change.before, t)}
              </span>
              <span aria-hidden className="text-fg-hint">
                →
              </span>
              <span className="min-w-16 text-right font-medium tabular-nums text-fg">
                {settingValue(change.param, change.after, t)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {missing > 0 && (
        <p className="mt-2 text-xs text-warning">
          {t('editor.check.missing', { count: missing })}
        </p>
      )}
    </>
  )
}
