import { useTranslation } from 'react-i18next'

interface UserEmailProps {
  email: string
  className?: string
}

/**
 * A user's sign-in email (Google or Apple) as quiet secondary text: truncated when long,
 * the full address in the tooltip.
 */
export function UserEmail({ email, className = 'text-xs' }: UserEmailProps) {
  const { t } = useTranslation('users')
  return (
    <span
      data-testid="user-email"
      title={t('signInEmail', { email })}
      className={`block min-w-0 truncate text-fg-hint ${className}`}
    >
      {email}
    </span>
  )
}
