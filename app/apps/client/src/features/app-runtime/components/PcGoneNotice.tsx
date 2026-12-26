import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { goOnWithoutText, onWaitingForText } from '../service/unsavedText'

/**
 * The church computer went off while the user has text here not saved: it
 * waits for the computer, or the user goes on without it (the app then
 * starts over on the phone's own copy).
 */
export function PcGoneNotice() {
  const { t } = useTranslation('common')
  const [waiting, setWaiting] = useState(false)
  useEffect(() => onWaitingForText(setWaiting), [])
  if (!waiting) return null
  return (
    <div
      data-testid="church-pc-gone"
      role="status"
      className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[60] mx-auto flex max-w-md flex-col items-start gap-3 rounded-xl border border-line bg-panel p-4 shadow-popover"
    >
      <div className="text-sm">
        <p className="font-semibold text-fg">{t('churchPc.gone.title')}</p>
        <p className="mt-1 text-fg-label">{t('churchPc.gone.body')}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={goOnWithoutText}>
        {t('churchPc.gone.goOn')}
      </Button>
    </div>
  )
}
