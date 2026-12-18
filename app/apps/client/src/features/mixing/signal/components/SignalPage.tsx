import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'
import { SignalEnd } from './SignalEnd'
import { SignalLive } from './SignalLive'
import { useFollowPhoneTheme } from '../hooks/useFollowPhoneTheme'
import { useSignalPage } from '../hooks/useSignalPage'

/**
 * The phone test-signal page (`/signal/<id>`): opened by its link on the
 * church network, with no sign-in, by whoever holds the phone at the mics.
 * It plays the signal, says which mic to go to, and shows what the sound
 * desk hears and says, as the computer pushes it.
 */
export function SignalPage({ id }: { id: string }) {
  const { t } = useTranslation('mixing')
  const { state, levelDb, markExpired } = useSignalPage(id)
  useFollowPhoneTheme()
  const view = 'view' in state ? state.view : null
  const title = view?.title || t('signal.pageTitle')

  useEffect(() => {
    document.title = `${title} · Church Hub`
  }, [title])

  return (
    <div className="min-h-dvh bg-app px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <main
        data-testid="signal-page"
        className="mx-auto flex min-h-[calc(100dvh-32px)] w-full max-w-md flex-col gap-5"
      >
        <header className="flex items-center gap-3">
          <AppMark size={28} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">
            {title}
          </span>
          {view && view.steps.length > 1 && view.status === 'active' && (
            <span
              className="text-xs tabular-nums text-fg-hint"
              data-testid="signal-progress"
            >
              {t('signal.progress', {
                step: view.step + 1,
                total: view.steps.length,
              })}
            </span>
          )}
        </header>
        {state.kind === 'loading' && (
          <p className="py-16 text-center text-sm text-fg-label">
            {t('signal.connecting')}
          </p>
        )}
        {state.kind === 'unreachable' && (
          <p
            role="alert"
            className="rounded-xl border border-line bg-panel p-3.5 text-sm text-fg-body"
          >
            {t('signal.unreachable')}
          </p>
        )}
        {state.kind === 'expired' && <SignalEnd reason="expired" />}
        {view && view.status !== 'active' && <SignalEnd reason={view.status} />}
        {view && view.status === 'active' && state.kind !== 'expired' && (
          <SignalLive
            id={id}
            view={view}
            levelDb={levelDb}
            onExpired={markExpired}
          />
        )}
      </main>
    </div>
  )
}
