import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useAnalyticsConsent } from '../hooks/useAnalyticsConsent'
import { canAskForUsageData } from '../services/canAskForUsageData'

/**
 * Asks once per device whether it may share anonymous usage data; nothing is
 * sent from it before a yes. Only while the installation allows usage data,
 * and only in a window that asks (canAskForUsageData).
 */
export function UsageDataPrompt() {
  const { t } = useTranslation('privacy')
  const titleId = useId()
  const { enabled, answer, isLoading, isSaving, setAnswer } =
    useAnalyticsConsent()
  if (isLoading || !enabled || answer !== null || !canAskForUsageData()) {
    return null
  }

  return (
    <section
      aria-labelledby={titleId}
      data-testid="usage-data-prompt"
      className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[60] mx-auto max-w-sm rounded-xl border border-line bg-panel p-4 text-sm text-fg shadow-popover lg:inset-x-auto lg:top-auto lg:right-4 lg:bottom-4"
    >
      <h2 id={titleId} className="font-medium">
        {t('prompt.title')}
      </h2>
      <p className="mt-1 text-fg-hint">{t('prompt.body')}</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="max-lg:h-11 max-lg:px-5"
          disabled={isSaving}
          onClick={() => void setAnswer(false)}
        >
          {t('prompt.decline')}
        </Button>
        <Button
          size="sm"
          className="max-lg:h-11 max-lg:px-5"
          disabled={isSaving}
          onClick={() => void setAnswer(true)}
        >
          {t('prompt.accept')}
        </Button>
      </div>
    </section>
  )
}
