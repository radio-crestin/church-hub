import { useTranslation } from 'react-i18next'

/** "3 unread" / "More than 99 unread" for a count such as "3" or "99+". */
export function useUnreadLabel(count: string | undefined): string | undefined {
  const { t } = useTranslation('sidebar')
  if (!count) return undefined
  const number = Number.parseInt(count, 10)
  return count.endsWith('+')
    ? t('unread.moreThan', { count: number })
    : t('unread.count', { count: number })
}
