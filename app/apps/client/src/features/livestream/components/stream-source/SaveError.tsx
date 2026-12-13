import { useTranslation } from 'react-i18next'

/** What went wrong with the last change, in the server's words. */
export function SaveError({ error }: { error: Error | null }) {
  const { t } = useTranslation('livestream')
  if (!error) return null
  return (
    <p role="alert" className="mt-2 text-xs font-medium text-fg">
      {t('sourceSettings.saveFailed', { error: error.message })}
    </p>
  )
}
