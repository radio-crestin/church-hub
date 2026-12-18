import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { BandEditor } from './BandEditor'
import { PerformerEditor } from './PerformerEditor'
import { SubjectList } from './SubjectList'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MixingNotice } from '../../components/MixingNotice'
import { SetupCard } from '../../components/setup/SetupCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { usePerformerNames } from '../../stage/hooks/usePerformerNames'
import { useBands } from '../hooks/useBands'
import type { PeopleTab } from '../types'

const TABS: readonly PeopleTab[] = ['people', 'bands']

/**
 * Setup › People and bands: who sings, plays and preaches, with their voice
 * and saved sounds, and the bands with their sound, members and songs. The
 * one open is beside the list (in place of it on a phone).
 */
export function PeopleSection() {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const performers = usePerformerNames()
  const bands = useBands()
  const [tab, setTab] = useState<PeopleTab>('people')
  /** The open one: its id, null for a new one, undefined for none. */
  const [open, setOpen] = useState<string | null | undefined>(undefined)
  const close = () => setOpen(undefined)
  const bandList = bands.data ?? []

  if (bands.isError) return <MixingNotice>{t('people.failed')}</MixingNotice>

  const rows =
    tab === 'people'
      ? performers.map((p) => ({
          id: p.id,
          name: p.name,
          meta: t(`people.roles.${p.role}`),
        }))
      : bandList.map((b) => ({
          id: b.id,
          name: b.name,
          meta: t('people.band.summary', {
            people: t('people.band.peopleCount', { count: b.memberIds.length }),
            songs: t('people.band.songCount', { count: b.songs.length }),
          }),
        }))

  return (
    <div className="flex flex-col gap-3" data-testid="mixing-people">
      <SetupCard
        title={t('people.title')}
        description={t('people.description')}
        actions={
          <Button
            variant="secondary"
            className="h-11 md:h-9"
            disabled={!canSetup}
            onClick={() => setOpen(null)}
            data-testid={
              tab === 'people' ? 'mixing-people-add' : 'mixing-band-add'
            }
          >
            {tab === 'people' ? t('people.add') : t('people.band.add')}
          </Button>
        }
      >
        <SegmentedTabs
          label={t('people.tabs.label')}
          options={TABS}
          value={tab}
          onChange={(next) => {
            setTab(next)
            close()
          }}
          optionLabel={(option) => t(`people.tabs.${option}`)}
          testId="mixing-people-tab"
        />
      </SetupCard>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <section
          aria-label={t(`people.tabs.${tab}`)}
          className={`rounded-xl border border-line bg-panel p-2 lg:w-72 lg:shrink-0 ${open !== undefined ? 'hidden lg:block' : ''}`}
        >
          <SubjectList
            key={tab}
            rows={rows}
            selectedId={open ?? null}
            onOpen={setOpen}
            searchLabel={
              tab === 'people' ? t('people.search') : t('people.band.search')
            }
            empty={
              tab === 'people' ? t('people.empty') : t('people.band.empty')
            }
            testId={
              tab === 'people' ? 'mixing-people-list' : 'mixing-band-list'
            }
          />
        </section>
        {open !== undefined && (
          <div
            className="min-w-0 flex-1"
            aria-label={t('stage.editor')}
            role="region"
          >
            <Button
              variant="ghost"
              className="mb-2 h-11 lg:hidden"
              onClick={close}
            >
              {t('people.back')}
            </Button>
            {tab === 'people' ? (
              <PerformerEditor
                key={open ?? 'new'}
                performerId={open}
                onOpen={setOpen}
                onClose={close}
              />
            ) : (
              <BandEditor
                key={open ?? 'new'}
                band={bandList.find((b) => b.id === open) ?? null}
                bands={bandList}
                onOpen={setOpen}
                onClose={close}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
