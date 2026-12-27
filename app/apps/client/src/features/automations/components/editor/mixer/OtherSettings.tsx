import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MixValue } from '~/features/mixing/types'
import { mixValueKey } from '~/features/mixing/utils/mixValueKey'
import { HeaderIconButton } from '~/ui/button'
import type { SentenceContext } from '../../../utils/sentenceContext'
import { settingLabel } from '../../../utils/settingLabel'
import { settingValue } from '../../../utils/settingValue'
import { withoutValue } from '../../../utils/values'
import { SettingLabel } from '../../SettingLabel'

interface OtherSettingsProps {
  /** What the automation sets that no channel's row shows. */
  others: MixValue[]
  values: MixValue[]
  context: SentenceContext
  onChange: (values: MixValue[]) => void
}

/** The automation's settings beyond mutes and volumes, each with its value and a way to take it out. */
export function OtherSettings({
  others,
  values,
  context,
  onChange,
}: OtherSettingsProps) {
  const { t } = useTranslation('automations')
  if (others.length === 0) return null
  return (
    <div>
      <h3 className="text-sm text-fg-label">{t('editor.do.others')}</h3>
      <ul data-testid="automation-other-settings">
        {others.map((value) => (
          <li
            key={mixValueKey(value)}
            className="flex min-h-11 items-center gap-3 border-b border-line text-sm last:border-b-0"
          >
            <span className="min-w-0 flex-1 break-words">
              <SettingLabel setting={value} context={context} />
            </span>
            <span className="shrink-0 tabular-nums text-fg">
              {settingValue(value.param, value.value, t)}
            </span>
            <HeaderIconButton
              label={t('editor.do.removeSetting', {
                name: settingLabel(value, context),
              })}
              onClick={() => onChange(withoutValue(values, value))}
            >
              <X aria-hidden strokeWidth={1.5} className="h-4 w-4" />
            </HeaderIconButton>
          </li>
        ))}
      </ul>
    </div>
  )
}
