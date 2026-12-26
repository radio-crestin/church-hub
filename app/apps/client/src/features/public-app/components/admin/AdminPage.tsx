import { ExternalLink, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { EmptyState, Page, PageHeader } from '~/ui/page'
import { AdminChurchList } from './AdminChurchList'
import { SharedLibraryList } from './SharedLibraryList'
import { useSwitcherChurches } from '../../hooks/useSwitcherChurches'
import { goToChurch } from '../../service/goToChurch'
import type { MemberChurch } from '../../service/webSignIn'
import { ListMessage } from '../ListMessage'

type Tab = 'churches' | 'libraries'

/** What a Church Hub super admin opens: every church, as its super admin. */
function useOpenChurch() {
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const open = (church: MemberChurch) => {
    setOpeningId(church.churchId)
    setFailed(false)
    goToChurch(church).catch(() => {
      setOpeningId(null)
      setFailed(true)
    })
  }
  return { openingId, failed, open }
}

/**
 * Church Hub's own admin page, inside the web app (the sidebar's Admin,
 * shown to super admins): every church on the service, opened as its
 * super admin (audited), every shared library, and the admin panel
 * online. The backend checks the account on every call; anyone else (and
 * the desktop app, which has no web sign-in) is told it is admins' only.
 */
export function AdminPage() {
  const { t } = useTranslation('churches')
  const account = useSwitcherChurches('', isWebApp)
  const [tab, setTab] = useState<Tab>('churches')
  const church = useOpenChurch()

  if (account.loading) {
    return (
      <Page testId="admin-page">
        <PageHeader title={t('admin.title')} />
        <div className="h-40 rounded-xl bg-field" aria-busy="true" />
      </Page>
    )
  }

  if (!account.superAdmin) {
    return (
      <Page testId="admin-page">
        <PageHeader title={t('admin.title')} />
        <EmptyState
          icon={ShieldCheck}
          title={t('admin.only')}
          hint={t('admin.onlyHint')}
          panel
          testId="admin-only"
        />
      </Page>
    )
  }

  return (
    <Page testId="admin-page">
      <PageHeader
        title={t('admin.title')}
        actions={
          account.adminPanelUrl && (
            <a
              href={account.adminPanelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-8 items-center gap-2 rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus max-md:min-h-11"
              data-testid="admin-panel-link"
            >
              <span className={PHONE_BAR_LABEL}>{t('admin.panel')}</span>
              <ExternalLink strokeWidth={1.5} className="h-4 w-4" />
            </a>
          )
        }
      />
      <p data-testid="admin-signed-in" className="text-sm text-fg-label">
        {t('admin.signedInAs', { email: account.email })}
      </p>
      {/* One panel, as a page's content sits on (DESIGN.md): its fields and
          tabs stand out from it in both themes. */}
      <div className="flex w-full max-w-3xl flex-col gap-3 rounded-xl border border-line bg-panel p-3">
        <div
          role="tablist"
          className="flex w-full rounded-[10px] bg-field p-0.5 sm:inline-flex sm:w-auto sm:self-start"
        >
          {(['churches', 'libraries'] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
              className="min-h-11 flex-1 rounded-lg px-4 text-sm font-medium text-fg-label aria-selected:bg-selected aria-selected:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus sm:flex-none md:min-h-9"
              data-testid={`super-admin-tab-${name}`}
            >
              {t(`admin.tabs.${name}`)}
            </button>
          ))}
        </div>
        {tab === 'churches' ? (
          <>
            <AdminChurchList
              openingId={church.openingId}
              onOpen={church.open}
            />
            {church.failed && (
              <div role="alert">
                <ListMessage>{t('admin.failed')}</ListMessage>
              </div>
            )}
          </>
        ) : (
          <SharedLibraryList />
        )}
      </div>
    </Page>
  )
}
