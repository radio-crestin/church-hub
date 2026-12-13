import { QueryClientProvider } from '@tanstack/react-query'
import { ArrowLeft, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { queryClient } from '~/provider/QueryClientProvider'
import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { BrowseBible } from './BrowseBible'
import { BrowseSongs } from './BrowseSongs'
import { useOnline } from '../hooks/useOnline'

const TABS = ['songs', 'bible'] as const
type Tab = (typeof TABS)[number]

/**
 * The phone app with no church computer: Church Hub's public library and
 * a Bible, read from the internet, read only. Nothing is kept on the phone.
 */
export function PhoneBrowse({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation('settings')
  const online = useOnline()
  const [tab, setTab] = useState<Tab>('songs')

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-dvh bg-panel px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div data-testid="phone-browse" className="mx-auto w-full max-w-2xl">
          <Button
            variant="ghost"
            size="lg"
            onClick={onBack}
            className="-ml-4"
            data-testid="phone-start-back"
          >
            <ArrowLeft strokeWidth={1.5} className="h-4 w-4" />
            {t('sections.apiUrl.setup.back')}
          </Button>
          <h1 className="mt-2 text-lg font-semibold text-fg">
            {t('sections.apiUrl.browse.title')}
          </h1>
          <div
            role="tablist"
            className="mt-4 inline-flex rounded-[10px] bg-field p-0.5"
          >
            {TABS.map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={tab === name}
                onClick={() => setTab(name)}
                className="min-h-11 rounded-lg px-4 text-sm font-medium text-fg-label aria-selected:bg-selected aria-selected:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
                data-testid={`browse-tab-${name}`}
              >
                {t(`sections.apiUrl.browse.tabs.${name}`)}
              </button>
            ))}
          </div>
          <div className="mt-6">
            {!online ? (
              <EmptyState
                icon={WifiOff}
                title={t('sections.apiUrl.browse.offline.title')}
                hint={t('sections.apiUrl.browse.offline.hint')}
              />
            ) : tab === 'songs' ? (
              <BrowseSongs />
            ) : (
              <BrowseBible />
            )}
          </div>
        </div>
      </div>
    </QueryClientProvider>
  )
}
