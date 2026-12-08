import { useTranslation } from 'react-i18next'

import { useServerTabAsleep } from '../hooks/useServerTabAsleep'

/**
 * Says so while the tab running this page's server doesn't answer (a phone
 * put it to sleep in the background): what this page asks waits for it.
 * Gone once it answers again, or this tab takes the server over.
 */
export function ServerTabAsleepNotice() {
  const { t } = useTranslation('common')
  if (!useServerTabAsleep()) return null
  return (
    <div
      data-testid="server-tab-asleep"
      role="status"
      className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-md rounded-xl border border-line bg-panel p-4 text-sm text-fg shadow-popover"
    >
      <p className="font-semibold">{t('serverTabAsleep.title')}</p>
      <p className="mt-1 text-fg-hint">{t('serverTabAsleep.body')}</p>
    </div>
  )
}
