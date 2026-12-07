import { Loader2, LogIn } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'
import { Button } from '~/ui/button'
import { NoChurchHome } from './NoChurchHome'
import { SuperAdminHome } from './SuperAdminHome'
import {
  fetchMemberChurches,
  type MemberChurchesPage,
  openMemberChurch,
  type SignInReturn,
  startWebSignIn,
} from '../service/webSignIn'

type State =
  | { kind: 'start'; failed: boolean }
  | { kind: 'loading' }
  | { kind: 'churches'; ticket: string; page: MemberChurchesPage }

/**
 * The web app's sign-in (`/login`): Google, then the churches where the
 * account is a user (its email on a user in the church's Settings ›
 * Users), one tap opening Church Hub as that user. Started from a church's
 * page, that church opens at once. A Church Hub super admin gets every
 * church and shared library instead (SuperAdminHome).
 */
export function LoginPage({ signIn }: { signIn: SignInReturn | null }) {
  const { t } = useTranslation('publicApp')
  const [state, setState] = useState<State>(
    signIn?.kind === 'signedIn'
      ? { kind: 'loading' }
      : { kind: 'start', failed: signIn?.kind === 'failed' },
  )

  const open = (ticket: string, churchId: string) => {
    setState({ kind: 'loading' })
    openMemberChurch(ticket, churchId).catch(() =>
      setState({ kind: 'start', failed: true }),
    )
  }

  useEffect(() => {
    document.title = `${t('login.title')} · ${t('appName')}`
    if (signIn?.kind !== 'signedIn') return
    const { ticket, slug } = signIn
    fetchMemberChurches(ticket)
      .then((page) => {
        // Only a church the account is a user of opens by itself.
        const wanted = page.churches.find(
          (church) =>
            church.access === 'member' && slug && church.slug === slug,
        )
        if (wanted) return open(ticket, wanted.churchId)
        setState({ kind: 'churches', ticket, page })
      })
      .catch(() => setState({ kind: 'start', failed: true }))
  }, [signIn, t])

  /** Asks again after the church added this email: its church opens, or the list shows. */
  const checkAgain = async (ticket: string) => {
    const page = await fetchMemberChurches(ticket)
    if (page.churches.length === 0) return false
    if (page.churches.length === 1) open(ticket, page.churches[0].churchId)
    else setState({ kind: 'churches', ticket, page })
    return true
  }

  const admin = state.kind === 'churches' && state.page.superAdmin
  const noChurch =
    state.kind === 'churches' && !admin && state.page.churches.length === 0

  return (
    <div className="min-h-dvh bg-app pb-[max(2rem,env(safe-area-inset-bottom))]">
      <main
        className={`mx-auto flex w-full flex-col gap-6 px-4 pt-[max(4rem,env(safe-area-inset-top))] ${admin ? 'max-w-2xl' : noChurch ? 'max-w-lg' : 'max-w-sm'}`}
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-fg">
          <AppMark size={24} />
          {t('appName')}
        </span>
        {!noChurch && (
          <div className="space-y-2">
            <h1 className="text-lg font-semibold text-fg">
              {admin ? t('login.admin.title') : t('login.title')}
            </h1>
            <p className="text-sm text-fg-label">
              {state.kind === 'churches' && admin
                ? t('login.admin.description', { email: state.page.email })
                : t('login.description')}
            </p>
          </div>
        )}

        {state.kind === 'loading' && (
          <div
            className="flex items-center gap-2 text-sm text-fg-label"
            aria-busy="true"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('login.opening')}
          </div>
        )}

        {state.kind === 'start' && (
          <div className="space-y-3">
            <Button
              size="lg"
              className="w-full"
              onClick={() => startWebSignIn(null)}
              data-testid="web-sign-in"
            >
              <LogIn strokeWidth={1.5} className="h-4 w-4" />
              {t('login.google')}
            </Button>
            {state.failed && (
              <p role="alert" className="text-sm font-medium text-fg">
                {t('login.failed')}
              </p>
            )}
          </div>
        )}

        {state.kind === 'churches' && admin && (
          <SuperAdminHome
            ticket={state.ticket}
            first={state.page}
            onOpen={(churchId) => open(state.ticket, churchId)}
          />
        )}

        {state.kind === 'churches' &&
          !admin &&
          (noChurch ? (
            <NoChurchHome
              ticket={state.ticket}
              email={state.page.email}
              onCheckAgain={() => checkAgain(state.ticket)}
            />
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
              {state.page.churches.map((church) => (
                <li key={church.churchId}>
                  <button
                    type="button"
                    onClick={() => open(state.ticket, church.churchId)}
                    className="flex min-h-14 w-full flex-col items-start justify-center px-4 py-2.5 text-left hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
                    data-testid="web-sign-in-church"
                  >
                    <span className="text-sm font-medium text-fg">
                      {church.name}
                    </span>
                    <span className="text-xs text-fg-hint">
                      {t('login.asUser', { name: church.userName })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </main>
    </div>
  )
}
