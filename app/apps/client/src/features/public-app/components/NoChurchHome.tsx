import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FoundChurchForm } from './FoundChurchForm'
import { JoinChurchPanel } from './JoinChurchPanel'
import { loginQueryClient } from '../service/loginQueryClient'

type Tab = 'join' | 'found'

interface NoChurchHomeProps {
  email: string
  /** In a church already, adding one more (the app's switcher). */
  adding?: boolean
  /** Asks the service again; false while the account is still in no church. */
  onCheckAgain: () => Promise<boolean>
}

/**
 * An account in no church, after the web sign-in: join the church it
 * goes to (find it, ask its Super Admin to add this email, check again),
 * or start a new one that runs right here in the browser.
 */
export function NoChurchHome({
  email,
  adding = false,
  onCheckAgain,
}: NoChurchHomeProps) {
  const { t } = useTranslation('publicApp')
  const [tab, setTab] = useState<Tab>('join')

  return (
    <QueryClientProvider client={loginQueryClient}>
      <section className="space-y-6" data-testid="web-sign-in-no-church">
        <div className="space-y-2">
          <h1 className="text-lg font-semibold text-fg">
            {adding
              ? t('login.addChurch.title')
              : t('login.noChurch.title', { email })}
          </h1>
          <p className="text-sm text-fg-label">
            {adding ? t('login.addChurch.body') : t('login.noChurch.body')}
          </p>
        </div>
        <div className="space-y-5 rounded-xl border border-line bg-panel p-4">
          <div
            role="tablist"
            className="inline-flex rounded-[10px] bg-field p-0.5"
          >
            {(['join', 'found'] as const).map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                id={`no-church-tab-${name}`}
                aria-selected={tab === name}
                aria-controls="no-church-panel"
                onClick={() => setTab(name)}
                className="min-h-11 rounded-lg px-4 text-sm font-medium text-fg-label md:min-h-9 aria-selected:bg-selected aria-selected:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
                data-testid={`no-church-tab-${name}`}
              >
                {t(`login.noChurch.tabs.${name}`)}
              </button>
            ))}
          </div>
          <div
            id="no-church-panel"
            role="tabpanel"
            aria-labelledby={`no-church-tab-${tab}`}
          >
            {tab === 'join' ? (
              <JoinChurchPanel email={email} onCheckAgain={onCheckAgain} />
            ) : (
              <FoundChurchForm />
            )}
          </div>
        </div>
      </section>
    </QueryClientProvider>
  )
}
