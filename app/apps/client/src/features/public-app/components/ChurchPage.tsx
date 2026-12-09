import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'
import { ChurchPrograms } from './ChurchPrograms'
import { ChurchSongs } from './ChurchSongs'
import { ChurchSongView } from './ChurchSongView'
import { SessionNotice } from './SessionNotice'
import { appHomeOf } from '../service/appHome'
import {
  activateChurch,
  type ChurchBinding,
  listChurchBindings,
  saveChurchBinding,
} from '../service/churchBinding'
import {
  type ChurchLibrary,
  type ChurchPageResult,
  churchMatchOf,
  type PublicChurch,
} from '../service/churchPage'
import { fetchManifest } from '../service/publicLibrary'

const BASE = import.meta.env.BASE_URL

/** "Sign in": its code loads on the tap, so the page stays light. */
const signIn = (slug: string) =>
  import('../service/signInFromChurchPage').then((flow) =>
    flow.signInFromChurchPage(slug),
  )
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 60_000 } },
})

type Tab = 'songs' | 'programs'

/** The song open in the address (`?song=<id>`), so Back and links work. */
function useOpenSong() {
  const read = () => new URLSearchParams(window.location.search).get('song')
  const [songId, setSongId] = useState(read)
  useEffect(() => {
    const onPop = () => setSongId(read())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const open = (id: string | null) => {
    const url = new URL(window.location.href)
    if (id) url.searchParams.set('song', id)
    else url.searchParams.delete('song')
    window.history.pushState(null, '', url)
    setSongId(id)
    window.scrollTo(0, 0)
  }
  return [songId, open] as const
}

/** This browser's binding to the church, when it keeps one (its page's churchMatch). */
function useOwnBinding(church: PublicChurch) {
  const [own, setOwn] = useState<ChurchBinding | null>(null)
  useEffect(() => {
    for (const binding of listChurchBindings()) {
      void churchMatchOf(binding.churchId).then((match) => {
        if (match === church.churchMatch) setOwn(binding)
      })
    }
  }, [church.churchMatch])
  return own
}

/** Opens the app on this church, under its current address. */
function openOwnChurch(binding: ChurchBinding, slug: string) {
  saveChurchBinding({ ...binding, slug })
  activateChurch(binding.churchId)
}

interface ChurchContentProps {
  church: PublicChurch
  /** A set of songs the address asked for (null: no longer shared). */
  library?: ChurchLibrary | null
}

function ChurchContent({ church, library }: ChurchContentProps) {
  const { t, i18n } = useTranslation('publicApp')
  const inSet = library !== undefined
  const source = inSet
    ? library && { ...library, name: '' }
    : (church.sources[0] ?? null)
  const hasPrograms = !inSet && church.programs.length > 0
  const [tab, setTab] = useState<Tab>(source ? 'songs' : 'programs')
  const [songId, openSong] = useOpenSong()
  const own = useOwnBinding(church)
  const manifest = useQuery({
    queryKey: ['public-manifest', source?.manifestUrl],
    queryFn: () => fetchManifest(source?.manifestUrl ?? ''),
    enabled: Boolean(source && songId),
  }).data
  const country =
    new Intl.DisplayNames([i18n.language, 'en'], { type: 'region' }).of(
      church.country,
    ) ?? church.country
  const place = `${church.city}, ${country}`

  useEffect(() => {
    if (songId) return
    document.title = `${church.name} · ${church.city}`
    const meta =
      document.querySelector('meta[name="description"]') ??
      document.head.appendChild(
        Object.assign(document.createElement('meta'), { name: 'description' }),
      )
    meta.setAttribute(
      'content',
      t('church.description', { name: church.name, place }),
    )
  }, [church, songId, place, t])

  const nothing = !source && !hasPrograms

  return (
    <div className="min-h-dvh bg-app pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-line bg-app pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center justify-between gap-3 px-4">
          <span className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em] text-fg">
            <AppMark size={24} />
            {t('appName')}
          </span>
          {own ? (
            <a
              href={appHomeOf(church)}
              onClick={() => openOwnChurch(own, church.slug)}
              className="flex min-h-11 items-center rounded-lg bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus md:min-h-8"
              data-testid="church-open-app"
            >
              {t('church.openApp')}
            </a>
          ) : (
            <button
              type="button"
              onClick={() => void signIn(church.slug)}
              className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-fg-body ring-1 ring-inset ring-line-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus md:min-h-8"
              data-testid="church-sign-in"
            >
              {t('church.signIn')}
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-8">
        {source && songId && manifest ? (
          <ChurchSongView
            manifestUrl={source.manifestUrl}
            manifest={manifest}
            songId={songId}
            churchName={church.name}
            onBack={() => openSong(null)}
          />
        ) : (
          <>
            <h1
              className="text-2xl font-semibold tracking-[-0.02em] text-fg"
              data-testid="church-name"
            >
              {church.name}
            </h1>
            <p
              className="mt-1 text-sm text-fg-label"
              data-testid="church-place"
            >
              {place}
            </p>
            {inSet && library && (
              <p
                className="mt-4 text-sm text-fg-label"
                data-testid="church-set"
              >
                {t('church.sharedSet')}{' '}
                <a
                  href={`${BASE}${church.slug}`}
                  className="text-fg underline decoration-line underline-offset-2 hover:decoration-fg"
                >
                  {t('church.seePage')}
                </a>
              </p>
            )}
            {nothing ? (
              <SessionNotice
                notice={inSet ? 'church.setGone' : 'church.nothingPublic'}
              />
            ) : (
              <>
                {source && hasPrograms && (
                  <div
                    role="tablist"
                    className="mt-6 inline-flex rounded-[10px] bg-field p-0.5"
                  >
                    {(['songs', 'programs'] as const).map((name) => (
                      <button
                        key={name}
                        type="button"
                        role="tab"
                        aria-selected={tab === name}
                        onClick={() => setTab(name)}
                        className="min-h-11 rounded-lg px-4 text-sm font-medium text-fg-label md:min-h-9 aria-selected:bg-selected aria-selected:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
                        data-testid={`church-tab-${name}`}
                      >
                        {t(`church.tabs.${name}`)}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-6">
                  {tab === 'songs' && source ? (
                    <ChurchSongs
                      source={source}
                      onOpen={(_, id) => openSong(id)}
                    />
                  ) : (
                    <ChurchPrograms programs={church.programs} />
                  )}
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}

/**
 * A church's page on the web app (`<web app>/<slug>`): its name and place,
 * and what it made public (its Public user's choices): its songs, to
 * search and read, and its programs; or one set of songs it shared
 * (`/<slug>/s/<sourceId>`). A device of the church gets a way into the
 * app.
 */
export function ChurchPage({ result }: { result: ChurchPageResult }) {
  if (result.kind !== 'found') {
    return (
      <div className="min-h-dvh bg-app px-4">
        <SessionNotice
          notice={
            result.kind === 'notFound' ? 'church.notFound' : 'church.offline'
          }
          onRetry={
            result.kind === 'offline'
              ? () => window.location.reload()
              : undefined
          }
        />
      </div>
    )
  }
  return (
    <QueryClientProvider client={queryClient}>
      <ChurchContent church={result.church} library={result.library} />
    </QueryClientProvider>
  )
}
