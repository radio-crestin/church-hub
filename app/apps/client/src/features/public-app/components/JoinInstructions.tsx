import { Check, Copy, Loader2, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { createLogger } from '~/utils/logger'
import { LOGIN_PATH } from '../service/loginPath'
import type { FoundChurch } from '../service/searchPublicChurches'

const BASE = import.meta.env.BASE_URL
const logger = createLogger('public-app')

interface JoinInstructionsProps {
  email: string
  /** The church picked from the search; null: not found or not picked. */
  church: FoundChurch | null
  /** Asks the service again; false while the account is still in no church. */
  onCheckAgain: () => Promise<boolean>
}

/**
 * How to get into a church: its Super Admin adds this email to a user in
 * Church Hub (the desktop's real labels), then a check here. A ready
 * message to send them, with the church's page (or the sign-in) to come
 * back to.
 */
export function JoinInstructions({
  email,
  church,
  onCheckAgain,
}: JoinInstructionsProps) {
  const { t } = useTranslation('publicApp')
  const [copied, setCopied] = useState(false)
  const [check, setCheck] = useState<'idle' | 'busy' | 'notYet' | 'failed'>(
    'idle',
  )
  const churchName = church?.name ?? t('login.join.yourChurch')
  const link = `${window.location.origin}${church ? `${BASE}${church.slug}` : LOGIN_PATH}`
  const message = t('login.join.message', { church: churchName, email, link })

  // Without clipboard access the message stays on screen to select.
  const copy = () =>
    navigator.clipboard
      .writeText(message)
      .then(() => setCopied(true))
      .catch((error) => logger.warn('Copying the join message failed', error))
  const checkAgain = () => {
    setCheck('busy')
    onCheckAgain()
      .then((found) => setCheck(found ? 'idle' : 'notYet'))
      .catch(() => setCheck('failed'))
  }

  return (
    <section
      className="space-y-4 border-t border-line pt-5"
      aria-labelledby="join-instructions-title"
      data-testid="join-instructions"
    >
      <h2
        id="join-instructions-title"
        className="text-base font-semibold text-fg"
      >
        {t('login.join.howTitle', { church: churchName })}
      </h2>
      <ol className="list-decimal space-y-2 pl-5 text-sm text-fg-body marker:text-fg-hint">
        <li>{t('login.join.stepAsk', { church: churchName, email })}</li>
        <li>{t('login.join.stepAdd')}</li>
        <li>{t('login.join.stepCheck')}</li>
      </ol>
      <div className="space-y-2">
        <p className="text-xs text-fg-hint">{t('login.join.messageLabel')}</p>
        <p
          className="whitespace-pre-line rounded-[10px] bg-field px-3 py-2.5 text-sm text-fg-body"
          data-testid="join-message"
        >
          {message}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 flex-1 md:min-h-9"
          onClick={copy}
          data-testid="join-copy"
        >
          {copied ? (
            <Check strokeWidth={1.5} className="h-4 w-4" />
          ) : (
            <Copy strokeWidth={1.5} className="h-4 w-4" />
          )}
          {copied ? t('login.join.copied') : t('login.join.copy')}
        </Button>
        <Button
          type="button"
          className="min-h-11 flex-1 md:min-h-9"
          onClick={checkAgain}
          disabled={check === 'busy'}
          data-testid="join-check-again"
        >
          {check === 'busy' ? (
            <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw strokeWidth={1.5} className="h-4 w-4" />
          )}
          {t('login.join.checkAgain')}
        </Button>
      </div>
      {(check === 'notYet' || check === 'failed') && (
        <p
          role="status"
          className="text-sm text-fg-label"
          data-testid="join-not-yet"
        >
          {check === 'notYet'
            ? t('login.join.notYet', { email })
            : t('login.join.checkFailed')}
        </p>
      )}
    </section>
  )
}
