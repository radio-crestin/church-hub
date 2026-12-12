import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

/** The webhooks couldn't be read: say so (never "none yet"), and retry. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('webhooks')
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-4"
    >
      <p className="text-sm text-fg-body">{t('page.loadFailed')}</p>
      <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
        {t('page.retry')}
      </Button>
    </div>
  )
}
