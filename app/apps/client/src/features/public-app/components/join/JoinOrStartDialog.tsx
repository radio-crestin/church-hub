import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FoundChurchForm } from './FoundChurchForm'
import { JoinChurchPanel } from './JoinChurchPanel'
import { JoinLinkForm } from './JoinLinkForm'
import { SignInPrompt } from './SignInPrompt'

type Tab = 'join' | 'found'

interface JoinOrStartDialogProps {
  /** The signed-in Google account; null: signed out (a join link still works). */
  email: string | null
  /** Asks the service again; false while the account is still in no church. */
  onCheckAgain: () => Promise<boolean>
  onClose: () => void
}

/** The Join tab: find the church and ask its admin, or a join link; signed out, the link and a sign-in. */
function JoinTab({
  email,
  onCheckAgain,
}: Omit<JoinOrStartDialogProps, 'onClose'>) {
  const { t } = useTranslation('churches')
  if (email)
    return <JoinChurchPanel email={email} onCheckAgain={onCheckAgain} />
  return (
    <div className="space-y-5" data-testid="join-church">
      <SignInPrompt why={t('signIn.join')} />
      <JoinLinkForm />
    </div>
  )
}

/**
 * Joining the church you go to, or starting one, from the church menu: a
 * dialog over the app, full screen on a phone. Joining finds the church
 * and what to ask its admin (then "Check again"), or takes its join link;
 * starting founds one that runs here in the browser. Both but the link
 * need the Google sign-in, which it offers.
 */
export function JoinOrStartDialog({
  email,
  onCheckAgain,
  onClose,
}: JoinOrStartDialogProps) {
  const { t } = useTranslation('churches')
  const [tab, setTab] = useState<Tab>('join')
  const dialogRef = useRef<HTMLDialogElement>(null)
  // A press that starts and ends on the backdrop closes it (not a drag out of a field).
  const pressedOutside = useRef(false)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onMouseDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) {
          event.currentTarget.close()
        }
      }}
      aria-labelledby="join-or-start-title"
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-panel p-0 text-fg backdrop:bg-black/50 md:m-auto md:h-auto md:max-h-[min(46rem,calc(100dvh-2rem))] md:w-[min(34rem,calc(100vw-2rem))] md:rounded-xl md:border md:border-line md:shadow-popover"
      data-testid="join-or-start"
    >
      <div className="flex h-full flex-col md:max-h-[inherit]">
        <header className="flex shrink-0 items-start gap-3 border-b border-line px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-3">
          <div className="min-w-0 flex-1 space-y-1">
            <h2
              id="join-or-start-title"
              className="text-base font-semibold text-fg"
            >
              {t('dialog.title')}
            </h2>
            <p className="text-sm text-fg-label">{t('dialog.body')}</p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t('dialog.close')}
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-8 md:w-8"
            data-testid="join-or-start-close"
          >
            <X strokeWidth={1.5} className="h-5 w-5 md:h-4 md:w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <div
            role="tablist"
            className="flex w-full rounded-[10px] bg-field p-0.5 md:inline-flex md:w-auto"
          >
            {(['join', 'found'] as const).map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                id={`join-or-start-tab-${name}`}
                aria-selected={tab === name}
                aria-controls="join-or-start-panel"
                onClick={() => setTab(name)}
                className="min-h-11 flex-auto whitespace-nowrap rounded-lg px-4 text-sm font-medium text-fg-label aria-selected:bg-selected aria-selected:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:min-h-9 md:flex-none"
                data-testid={`no-church-tab-${name}`}
              >
                {t(`dialog.tabs.${name}`)}
              </button>
            ))}
          </div>
          <div
            id="join-or-start-panel"
            role="tabpanel"
            aria-labelledby={`join-or-start-tab-${tab}`}
          >
            {tab === 'join' ? (
              <JoinTab email={email} onCheckAgain={onCheckAgain} />
            ) : email ? (
              <FoundChurchForm />
            ) : (
              <SignInPrompt why={t('signIn.found')} />
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}
