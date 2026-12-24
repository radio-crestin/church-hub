import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { saveEmail } from '../services/savedEmail'
import { labelClass } from '../utils/fieldClasses'

interface EmailFieldProps {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}

/**
 * The reply address: optional and private, remembered on this device on
 * blur. Without it the request cannot get a reply.
 */
export function EmailField({ value, onChange, disabled }: EmailFieldProps) {
  const { t } = useTranslation()
  return (
    <div>
      <label htmlFor="feedback-email" className={labelClass}>
        {t('common:feedback.emailLabel')}
        <span className="font-normal text-fg-hint">
          {` ${t('common:feedback.optional')}`}
        </span>
      </label>
      <Input
        id="feedback-email"
        data-testid="feedback-email"
        type="email"
        autoComplete="email"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => saveEmail(event.target.value)}
        placeholder={t('common:feedback.emailPlaceholder')}
        disabled={disabled}
      />
      <p className="mt-1 text-xs text-fg-hint">
        {t('common:feedback.emailHint')}
      </p>
    </div>
  )
}
