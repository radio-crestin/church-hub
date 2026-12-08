import { Loader2, LogIn } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StartupCard } from '~/features/startup/components/StartupCard'
import { AppMark } from '~/ui/brand/AppMark'
import { Button } from '~/ui/button/Button'
import { BoundChurch } from './BoundChurch'
import { NoChurchHome } from './NoChurchHome'
import { SignedInAs } from './SignedInAs'
import { SignOutButton } from './SignOutButton'
import { SuperAdminHome } from './SuperAdminHome'
import { type ChurchBinding, getChurchBinding } from '../service/churchBinding'
import {
  endWebSignIn,
  keepWebSignIn,
  resumeWebSignIn,
  type WebSession,
} from '../service/webSession'
import {
  fetchMemberChurches,
  type MemberChurch,
  type MemberChurchesPage,
  openMemberChurch,
  type SignInReturn,
  startWebSignIn,
} from '../service/webSignIn'

type State =
  | { kind: 'start'; failed: boolean }
  | { kind: 'checking' }
  /** A church picked: the loading page's card, from here to the app. */
  | { kind: 'opening'; churchName: string }
  | { kind: 'bound'; binding: ChurchBinding }
  | { kind: 'churches'; page: MemberChurchesPage }

/**
 * The web app's sign-in (`/login`): Google once, then kept (an HttpOnly
 * cookie the backend sets; webSession), so later visits skip Google. A
 * browser that already has a church offers to open it (or switch); else
 * the churches where the account is a user (its email on a user in the
 * church's Settings › Users), one tap opening Church Hub as that user.
 * Started from a church's page, that church opens at once. A Church Hub
 * super admin gets every church and shared library instead
 * (SuperAdminHome).
 */
export function LoginPage({
  signIn,
  church,
  adding,
}: {
  signIn: SignInReturn | null
  /** Asked for from this church's page: it opens when the account is its user. */
  church: string | null
  /** Asked for to start or join one more church (the app's switcher). */
  adding: boolean
}) {
  const { t } = useTranslation('publicApp')
  const [session, setSession] = useState<WebSession | null>(null)
  const [state, setState] = useState<State>(() => {
    if (signIn?.kind === 'failed') return { kind: 'start', failed: true }
    const binding = signIn || church || adding ? null : getChurchBinding()
    return binding ? { kind: 'bound', binding } : { kind: 'checking' }
  })

  const fail = () => setState({ kind: 'start', failed: true })

  const open = (church: Pick<MemberChurch, 'churchId' | 'name' | 'slug'>) => {
    setState({ kind: 'opening', churchName: church.name })
    openMemberChurch(church).catch(fail)
  }

  /** The account's churches; `slug`'s opens at once when the account is its user. */
  const showChurches = useCallback((slug: string | null) => {
    setState({ kind: 'checking' })
    fetchMemberChurches()
      .then((page) => {
        // Only a church the account is a user of opens by itself.
        const wanted = page.churches.find(
          (church) =>
            church.access === 'member' && slug && church.slug === slug,
        )
        if (wanted) return open(wanted)
        setState({ kind: 'churches', page })
      })
      .catch(fail)
  }, [])

  useEffect(() => {
    document.title = `${t('login.title')} · ${t('appName')}`
  }, [t])

  useEffect(() => {
    if (signIn?.kind === 'signedIn') {
      keepWebSignIn(signIn.ticket)
        .then((kept) => {
          setSession(kept)
          showChurches(signIn.slug)
        })
        .catch(fail)
      return
    }
    if (signIn?.kind === 'failed') return
    resumeWebSignIn()
      .then((resumed) => {
        setSession(resumed)
        if (church) {
          return resumed ? showChurches(church) : startWebSignIn(church)
        }
        // A browser with a church stays on its "Open" until asked to switch.
        if (getChurchBinding() && !adding) return
        if (resumed) showChurches(null)
        else setState({ kind: 'start', failed: false })
      })
      .catch(() => {
        if (!getChurchBinding()) setState({ kind: 'start', failed: false })
      })
  }, [signIn, church, adding, showChurches])

  const switchChurch = () =>
    session ? showChurches(null) : startWebSignIn(null)

  const signOut = () => {
    setSession(null)
    const binding = getChurchBinding()
    setState(binding ? { kind: 'bound', binding } : { kind: 'checking' })
    endWebSignIn()
      .catch(() => {})
      .finally(() => {
        if (!binding) setState({ kind: 'start', failed: false })
      })
  }

  /** Asks again after the church added this email: its church opens, or the list shows. */
  const checkAgain = async () => {
    const page = await fetchMemberChurches()
    if (page.churches.length === 0) return false
    if (page.churches.length === 1) open(page.churches[0])
    else setState({ kind: 'churches', page })
    return true
  }

  const opening = state.kind === 'opening'
  const admin = state.kind === 'churches' && state.page.superAdmin && !adding
  const noChurch =
    state.kind === 'churches' &&
    !admin &&
    (adding || state.page.churches.length === 0)
  const boundName =
    state.kind === 'bound' ? state.binding.churchName : undefined
  const heading = admin
    ? { title: 'login.admin.title', description: 'login.admin.description' }
    : state.kind === 'bound'
      ? {
          title: 'login.bound.title',
          description: boundName
            ? 'login.bound.description'
            : 'login.bound.descriptionUnnamed',
        }
      : state.kind === 'churches'
        ? {
            title: 'login.churches.title',
            description: 'login.churches.description',
          }
        : { title: 'login.title', description: 'login.description' }

  return (
    <div className="min-h-dvh bg-app pb-[max(2rem,env(safe-area-inset-bottom))]">
      <main
        className={`mx-auto flex w-full flex-col gap-6 px-4 pt-[max(4rem,env(safe-area-inset-top))] ${admin ? 'max-w-2xl' : noChurch ? 'max-w-lg' : 'max-w-sm'}`}
      >
        {/* As tall with the sign-out as without it, and as the loading
            page's logo row (index.html), so nothing under it moves. */}
        <div className="flex min-h-11 min-w-0 items-center justify-between gap-3 md:min-h-8">
          <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-fg">
            <AppMark size={24} />
            {t('appName')}
          </span>
          {session && !opening && <SignOutButton onSignOut={signOut} />}
        </div>
        {opening && (
          <StartupCard
            message={t('login.opening', { church: state.churchName })}
          />
        )}
        {!noChurch && !opening && (
          <div className="space-y-2">
            <h1 className="text-lg font-semibold text-fg">
              {t(heading.title)}
            </h1>
            <p className="text-sm text-fg-label">
              {admin
                ? t('login.admin.description', { email: session?.email })
                : t(heading.description, { church: boundName })}
            </p>
            {session && !admin && <SignedInAs email={session.email} />}
          </div>
        )}

        {state.kind === 'bound' && (
          <BoundChurch binding={state.binding} onSwitch={switchChurch} />
        )}

        {state.kind === 'checking' && (
          <div
            className="flex items-center gap-2 text-sm text-fg-label"
            aria-busy="true"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('login.checking')}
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
          <SuperAdminHome first={state.page} onOpen={open} />
        )}

        {state.kind === 'churches' &&
          !admin &&
          (noChurch ? (
            <NoChurchHome
              email={state.page.email}
              adding={adding}
              onCheckAgain={checkAgain}
            />
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
              {state.page.churches.map((church) => (
                <li key={church.churchId}>
                  <button
                    type="button"
                    onClick={() => open(church)}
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
