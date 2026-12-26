import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppExitButton } from '~/features/app-links/components/AppExitButton'
import { leaveToApp } from '~/features/app-links/service/leaveToApp'
import { startAppOn } from '~/features/app-links/service/startAppOn'
import { ConnectingActions } from '~/features/phone-accounts'
import { SessionNotice } from '~/features/public-app/components/SessionNotice'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import type { JoinFailure } from '~/features/public-app/service/openChurchSession'
import { timeJoinStep } from '~/utils/timeJoinStep'
import { SwitchChurchQuestion } from './SwitchChurchQuestion'
import { connectPhoneToChurch } from '../service/connectPhoneToChurch'
import { lookUpInvite } from '../service/lookUpInvite'
import { pairedElsewhere } from '../service/pairedElsewhere'

type JoinStep =
  | { step: 'working' }
  | { step: 'asking'; church: ChurchBinding }
  | { step: 'failed'; reason: JoinFailure }

/**
 * An invite opened in the phone app (`/join?church=<slug>#t=…`): once
 * Church Hub Cloud accepts it, the phone joins the invite's church, signed
 * in as its user, and the app starts there, with the church's computer on
 * or off; connected to another church, it asks first.
 */
export function AppJoinPage({ slug }: { slug: string | null }) {
  const { t } = useTranslation('publicApp')
  const [state, setState] = useState<JoinStep>({ step: 'working' })

  const connect = useCallback(async (church: ChurchBinding) => {
    setState({ step: 'working' })
    await connectPhoneToChurch(church)
    startAppOn('/')
  }, [])

  useEffect(() => {
    void timeJoinStep('invite looked up on the hub', () =>
      lookUpInvite(window.location.hash, slug),
    ).then((found) => {
      if (found.kind === 'failed') {
        setState({ step: 'failed', reason: found.reason })
      } else if (pairedElsewhere(found.church)) {
        setState({ step: 'asking', church: found.church })
      } else {
        void connect(found.church)
      }
    })
  }, [slug, connect])

  return (
    <div className="min-h-dvh bg-app pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-line bg-app safe-area-top">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center px-4">
          <AppExitButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4" data-testid="app-join">
        {state.step === 'working' && (
          <div className="mx-auto flex max-w-sm flex-col gap-8 py-16">
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-fg-label" />
              <p className="text-sm text-fg-label">{t('appJoin.connecting')}</p>
            </div>
            <ConnectingActions />
          </div>
        )}
        {state.step === 'asking' && (
          <SwitchChurchQuestion
            churchName={state.church.churchName}
            onConnect={() => void connect(state.church)}
            onCancel={leaveToApp}
          />
        )}
        {state.step === 'failed' && (
          <SessionNotice
            notice={`joinFailed.${state.reason}`}
            onRetry={
              state.reason === 'offline'
                ? () => window.location.reload()
                : undefined
            }
          />
        )}
      </main>
    </div>
  )
}
