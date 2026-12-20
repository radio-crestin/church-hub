import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppExitButton } from '~/features/app-links/components/AppExitButton'
import { leaveToApp } from '~/features/app-links/service/leaveToApp'
import { startAppOn } from '~/features/app-links/service/startAppOn'
import { ConnectingActions } from '~/features/phone-accounts'
import { SessionNotice } from '~/features/public-app/components/SessionNotice'
import { timeJoinStep } from '~/utils/timeJoinStep'
import { SwitchChurchQuestion } from './SwitchChurchQuestion'
import { connectPhoneToChurch } from '../service/connectPhoneToChurch'
import {
  type Invite,
  type InviteFailure,
  lookUpInvite,
} from '../service/lookUpInvite'
import { pairedElsewhere } from '../service/pairedElsewhere'

type JoinStep =
  | { step: 'working' }
  | { step: 'asking'; invite: Invite }
  | { step: 'failed'; reason: InviteFailure }

/** Failures worth another try: the cloud or the computer may answer now. */
const RETRIED: InviteFailure[] = ['offline', 'unreachable']

/**
 * An invite opened in the phone app (`/join?church=<slug>#t=…`): the
 * phone connects to the invite's church computer, signed in as its user,
 * and the app starts there; connected to another one, it asks first.
 */
export function AppJoinPage({ slug }: { slug: string | null }) {
  const { t } = useTranslation('publicApp')
  const [state, setState] = useState<JoinStep>({ step: 'working' })

  const connect = useCallback(async (invite: Invite) => {
    setState({ step: 'working' })
    const connected = await timeJoinStep('connected and signed in', () =>
      connectPhoneToChurch(invite),
    )
    if (connected) startAppOn('/')
    else setState({ step: 'failed', reason: 'unreachable' })
  }, [])

  useEffect(() => {
    void timeJoinStep('invite looked up on the hub', () =>
      lookUpInvite(window.location.hash, slug),
    ).then((found) => {
      if (found.kind === 'failed') {
        setState({ step: 'failed', reason: found.reason })
      } else if (pairedElsewhere(found.invite.room)) {
        setState({ step: 'asking', invite: found.invite })
      } else {
        void connect(found.invite)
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
            churchName={state.invite.churchName}
            onConnect={() => void connect(state.invite)}
            onCancel={leaveToApp}
          />
        )}
        {state.step === 'failed' && (
          <SessionNotice
            notice={`joinFailed.${state.reason}`}
            onRetry={
              RETRIED.includes(state.reason)
                ? () => window.location.reload()
                : undefined
            }
          />
        )}
      </main>
    </div>
  )
}
