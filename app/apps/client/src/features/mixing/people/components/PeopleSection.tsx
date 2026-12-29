import { Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BandEditor } from './BandEditor'
import { PerformerEditor } from './PerformerEditor'
import { SubjectColumns } from './SubjectColumns'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MixingNotice } from '../../components/MixingNotice'
import { SetupAddButton } from '../../components/setup/SetupAddButton'
import { SetupToolbar } from '../../components/setup/SetupToolbar'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { usePerformerNames } from '../../stage/hooks/usePerformerNames'
import { useBands } from '../hooks/useBands'
import type { PeopleTab } from '../types'

const TABS: readonly PeopleTab[] = ['people', 'bands']

/**
 * Settings › Mixing › People and bands: who sings, plays and preaches, with their voice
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

  if (bands.isError) return <MixingNotice>{t('people.failed')}</MixingNotice>

  const bandList = bands.data ?? []
  const rows =
    tab === 'people'
      ? performers?.map((p) => ({
          id: p.id,
          name: p.name,
          meta: t(`people.roles.${p.role}`),
        }))
      : bands.data?.map((b) => ({
          id: b.id,
          name: b.name,
          meta: t('people.band.summary', {
            people: t('people.band.peopleCount', { count: b.memberIds.length }),
            songs: t('people.band.songCount', { count: b.songs.length }),
          }),
        }))

  return (
    <div
      className="flex flex-1 flex-col gap-3"
      data-fills-page
      data-testid="mixing-people"
    >
      <SetupToolbar
        actions={
          <SetupAddButton
            disabled={!canSetup}
            onClick={() => setOpen(null)}
            testId={tab === 'people' ? 'mixing-people-add' : 'mixing-band-add'}
          >
            {tab === 'people' ? t('people.add') : t('people.band.add')}
          </SetupAddButton>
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
      </SetupToolbar>
      <SubjectColumns
        listKey={tab}
        label={t(`people.tabs.${tab}`)}
        editorLabel={t('stage.editor')}
        icon={Users}
        rows={rows}
        selectedId={open ?? null}
        onOpen={setOpen}
        onBack={close}
        searchLabel={
          tab === 'people' ? t('people.search') : t('people.band.search')
        }
        empty={tab === 'people' ? t('people.empty') : t('people.band.empty')}
        testId={tab === 'people' ? 'mixing-people-list' : 'mixing-band-list'}
        editor={
          open !== undefined &&
          (tab === 'people' ? (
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
          ))
        }
      />
    </div>
  )
}
