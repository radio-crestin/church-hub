import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AdminChurchList } from './AdminChurchList'
import { SharedLibraryList } from './SharedLibraryList'
import type { MemberChurchesPage } from '../service/webSignIn'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
})

type Tab = 'churches' | 'libraries'

interface SuperAdminHomeProps {
  ticket: string
  /** The sign-in's first page of churches. */
  first: MemberChurchesPage
  onOpen: (churchId: string) => void
}

/**
 * What a Church Hub super admin gets after the web sign-in: every church
 * (opened as its super admin, audited), every shared library, and the
 * admin panel online.
 */
export function SuperAdminHome({ ticket, first, onOpen }: SuperAdminHomeProps) {
  const { t } = useTranslation('publicApp')
  const [tab, setTab] = useState<Tab>('churches')

  return (
    <QueryClientProvider client={queryClient}>
      <section className="space-y-6" data-testid="super-admin-home">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            className="inline-flex rounded-[10px] bg-field p-0.5"
          >
            {(['churches', 'libraries'] as const).map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={tab === name}
                onClick={() => setTab(name)}
                className="min-h-11 rounded-lg px-4 text-sm font-medium text-fg-label md:min-h-9 aria-selected:bg-selected aria-selected:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
                data-testid={`super-admin-tab-${name}`}
              >
                {t(`login.admin.tabs.${name}`)}
              </button>
            ))}
          </div>
          {first.adminPanelUrl && (
            <a
              href={first.adminPanelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-fg-body ring-1 ring-inset ring-line-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus md:min-h-9"
              data-testid="admin-panel-link"
            >
              {t('login.admin.panel')}
              <ExternalLink strokeWidth={1.5} className="h-4 w-4" />
            </a>
          )}
        </div>
        {tab === 'churches' ? (
          <AdminChurchList ticket={ticket} first={first} onOpen={onOpen} />
        ) : (
          <SharedLibraryList ticket={ticket} />
        )}
      </section>
    </QueryClientProvider>
  )
}
