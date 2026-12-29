import { useTranslation } from 'react-i18next'

import { LinkWithQr } from '~/features/shared-screens/components/LinkWithQr'
import { Button } from '~/ui/button'
import { LineCheckTable } from './LineCheckTable'
import { SignalMessageCard } from './SignalMessageCard'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { SignalSessionSummary } from '../types'

/** How long the desk's check waits for the phone's "I'm at the mic", and then listens at most (signal_phone_check). */
const WAIT_FOR_PHONE_SECONDS = 180
const LISTEN_AT_MOST_SECONDS = 60
/** The check runs that long by design: the request waits for it (its last window and the answer get a margin). */
const CHECK_TIMEOUT_MS =
  (WAIT_FOR_PHONE_SECONDS + LISTEN_AT_MOST_SECONDS + 30) * 1000

interface LineCheckSessionProps {
  session: SignalSessionSummary
  canControl: boolean
  isConnected: boolean
}

/** One line check: the phone's link and QR code, the mic it is at, the desk's last word, the table so far. */
export function LineCheckSession({
  session,
  canControl,
  isConnected,
}: LineCheckSessionProps) {
  const { t } = useTranslation('mixing')
  const check = useMixingToolAction('signal', 'signal_phone_check', {
    timeoutMs: CHECK_TIMEOUT_MS,
    leavesMix: true,
  })
  const update = useMixingToolAction('signal', 'signal_phone_update')
  const active = session.status === 'active'
  const current = session.steps[session.step]
  const last = session.step >= session.steps.length - 1
  const url = session.urls[0]

  return (
    <article
      data-testid="line-check-session"
      data-status={session.status}
      className="flex flex-col gap-3 rounded-lg border border-line p-3"
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-sm font-medium text-fg">{session.title}</h3>
        <span className="text-xs text-fg-hint">
          {active
            ? t('lineCheck.at', {
                step: session.step + 1,
                total: session.steps.length,
                label: current?.label ?? '',
              })
            : t(`lineCheck.status.${session.status}`)}
        </span>
      </header>
      {active && url && (
        <LinkWithQr
          url={url}
          label={t('lineCheck.link')}
          qrAlt={t('lineCheck.qr')}
          testId="line-check-link"
          canOpen
        />
      )}
      {active && !url && (
        <p className="text-sm text-fg-hint">{t('lineCheck.noNetwork')}</p>
      )}
      {active && session.message && (
        <SignalMessageCard message={session.message} />
      )}
      {active && canControl && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="lg"
            className="sm:h-9"
            disabled={!isConnected || check.isPending}
            onClick={() =>
              check.mutate({
                sessionId: session.id,
                waitSeconds: WAIT_FOR_PHONE_SECONDS,
                maxSeconds: LISTEN_AT_MOST_SECONDS,
              })
            }
            data-testid="line-check-listen"
          >
            {check.isPending
              ? t('lineCheck.waiting', { label: current?.label ?? '' })
              : t('lineCheck.listen', { label: current?.label ?? '' })}
          </Button>
          {!last && (
            <Button
              variant="secondary"
              size="lg"
              className="sm:h-9"
              disabled={update.isPending}
              onClick={() =>
                update.mutate({ sessionId: session.id, step: session.step + 2 })
              }
              data-testid="line-check-next"
            >
              {t('lineCheck.next')}
            </Button>
          )}
          <Button
            variant="ghost"
            size="lg"
            className="sm:h-9"
            disabled={update.isPending}
            onClick={() =>
              update.mutate({ sessionId: session.id, status: 'done' })
            }
            data-testid="line-check-end"
          >
            {t('lineCheck.end')}
          </Button>
        </div>
      )}
      {(check.error || update.error) && (
        <p role="alert" className="text-sm text-fg-body">
          {(check.error ?? update.error)?.message}
        </p>
      )}
      {session.mics.length > 0 && <LineCheckTable mics={session.mics} />}
    </article>
  )
}
