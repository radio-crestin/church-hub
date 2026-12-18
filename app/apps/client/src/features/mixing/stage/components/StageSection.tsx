import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MicEditor } from './MicEditor'
import { SourceEditor } from './SourceEditor'
import { StageRowItem } from './StageRowItem'
import { agentQueryKey } from '../../agents/constants'
import { MixingNotice } from '../../components/MixingNotice'
import { SetupCard } from '../../components/setup/SetupCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useLiveInputs } from '../hooks/useLiveInputs'
import { useMicLibrary } from '../hooks/useMicLibrary'
import { usePerformerNames } from '../hooks/usePerformerNames'
import { useRemoveStageItem } from '../hooks/useRemoveStageItem'
import { useStage } from '../hooks/useStage'
import type { StageSelection } from '../types'
import { rowWarnings } from '../utils/rowWarnings'
import { stageRows } from '../utils/stageRows'

/**
 * Setup › Stage: what is plugged into each console input, who stands at it
 * and what to watch out for, with the mic or source open beside the list.
 * Nothing here changes the console.
 */
export function StageSection() {
  const { t } = useTranslation('mixing')
  const queryClient = useQueryClient()
  const { canSetup } = useMixingConsole()
  const stage = useStage()
  const live = useLiveInputs()
  const library = useMicLibrary().data ?? []
  const performers = usePerformerNames()
  const removal = useRemoveStageItem(stage.data)
  const [selection, setSelection] = useState<StageSelection>(null)
  const [showEmpty, setShowEmpty] = useState(false)

  if (stage.isError) return <MixingNotice>{t('stage.failed')}</MixingNotice>
  if (!stage.data)
    return <p className="text-sm text-fg-hint">{t('stage.loading')}</p>

  const data = stage.data
  const inputs = live.data?.inputs ?? []
  const rows = stageRows(data, live.data?.inputs, showEmpty)
  const typeOf = (mic: { micType?: string; profileId?: string }) =>
    (mic.micType ?? library.find((m) => m.id === mic.profileId)?.micType) as
      | 'condenser'
      | 'ribbon'
      | undefined
  const modelOf = (id: string | undefined) =>
    library.find((m) => m.id === id)?.name
  const open = (row: (typeof rows)[number]) => {
    const mic = row.mics[0]
    const source = row.sources[0]
    setSelection(
      mic
        ? { kind: 'mic', id: mic.id }
        : source
          ? { kind: 'source', id: source.id }
          : { kind: 'mic', id: null },
    )
  }
  const selectedMic =
    selection?.kind === 'mic'
      ? (data.mics.find((m) => m.id === selection.id) ?? null)
      : null
  const selectedSource =
    selection?.kind === 'source'
      ? (data.sources.find((s) => s.id === selection.id) ?? null)
      : null
  const close = () => setSelection(null)
  const linkOf = (id: string, kind: 'mic' | 'source') =>
    data.performers.find((l) =>
      (kind === 'mic' ? l.micIds : l.sourceIds).includes(id),
    )?.performerId

  return (
    <div className="flex flex-col gap-3" data-testid="mixing-stage">
      <SetupCard
        title={t('stage.title', {
          room: data.room.id === 'main' ? t('stage.mainRoom') : data.room.name,
        })}
        description={t('stage.description')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              className="h-11 md:h-9"
              disabled={!canSetup}
              onClick={() => setSelection({ kind: 'mic', id: null })}
              data-testid="mixing-stage-add-mic"
            >
              {t('stage.addMic')}
            </Button>
            <Button
              variant="secondary"
              className="h-11 md:h-9"
              disabled={!canSetup}
              onClick={() => setSelection({ kind: 'source', id: null })}
              data-testid="mixing-stage-add-source"
            >
              {t('stage.addSource')}
            </Button>
          </div>
        }
      />
      {removal.removed && (
        <MixingNotice
          testId="mixing-stage-removed"
          action={
            <Button
              variant="ghost"
              size="sm"
              className="h-11 md:h-8"
              disabled={removal.undo.isPending}
              onClick={() =>
                removal.removed && removal.undo.mutate(removal.removed)
              }
              data-testid="mixing-stage-undo"
            >
              {t('stage.undo')}
            </Button>
          }
        >
          {t('stage.removed', { name: removal.removed.item.name })}
        </MixingNotice>
      )}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <section
          className={`min-w-0 flex-1 rounded-xl border border-line bg-panel p-2 ${selection ? 'hidden lg:block' : ''}`}
          aria-label={t('stage.inputs')}
        >
          <div className="flex items-center gap-2 px-2 pb-2 pt-1">
            <p className="min-w-0 flex-1 text-xs text-fg-hint">
              {live.isFetching
                ? t('stage.reading')
                : live.data?.live
                  ? t('stage.liveFrom', {
                      console: t(`stage.consoles.${live.data.console}`),
                    })
                  : t('stage.notLive')}
            </p>
            {live.data?.live && (
              <label className="flex min-h-11 items-center gap-2 text-xs text-fg-label md:min-h-8">
                <input
                  type="checkbox"
                  checked={showEmpty}
                  onChange={(e) => setShowEmpty(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                {t('stage.showEmpty')}
              </label>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 md:h-8 md:w-8"
              aria-label={t('stage.refresh')}
              disabled={live.isFetching}
              onClick={() =>
                queryClient.invalidateQueries({
                  queryKey: agentQueryKey('inputs'),
                })
              }
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="hidden grid-cols-[2.5rem_7rem_1fr_9rem_3rem] gap-x-3 border-b border-line px-2 pb-1.5 text-xs text-fg-hint md:grid">
            <span>{t('stage.columns.in')}</span>
            <span>{t('stage.columns.channel')}</span>
            <span>{t('stage.columns.plugged')}</span>
            <span>{t('stage.columns.who')}</span>
            <span>{t('stage.columns.phantom')}</span>
          </div>
          {rows.length === 0 ? (
            <p
              className="px-2 py-6 text-sm text-fg-hint"
              data-testid="mixing-stage-empty"
            >
              {t('stage.empty')}
            </p>
          ) : (
            <ul className="flex flex-col pt-1">
              {rows.map((row) => (
                <StageRowItem
                  key={row.key}
                  row={row}
                  warnings={rowWarnings(row, typeOf)}
                  modelOf={modelOf}
                  selected={
                    (selection?.kind === 'mic' &&
                      row.mics.some((m) => m.id === selection.id)) ||
                    (selection?.kind === 'source' &&
                      row.sources.some((s) => s.id === selection.id))
                  }
                  onOpen={() => open(row)}
                />
              ))}
            </ul>
          )}
          {data.conflicts.length > 0 && (
            <ul className="border-t border-line px-2 pt-2 text-xs text-fg-label">
              {data.conflicts.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
        </section>
        {selection && (
          <aside
            className="rounded-xl border border-line bg-panel p-4 lg:w-80 lg:shrink-0"
            aria-label={t('stage.editor')}
          >
            {selection.kind === 'mic' ? (
              <MicEditor
                key={selection.id ?? 'new'}
                stage={data}
                mic={selectedMic}
                inputs={inputs}
                library={library}
                performers={performers}
                canEdit={canSetup}
                onClose={close}
                onRemove={(mic) => {
                  removal.remove.mutate({
                    kind: 'mic',
                    item: mic,
                    performerId: linkOf(mic.id, 'mic'),
                  })
                  close()
                }}
              />
            ) : (
              <SourceEditor
                key={selection.id ?? 'new'}
                stage={data}
                source={selectedSource}
                inputs={inputs}
                performers={performers}
                canEdit={canSetup}
                onClose={close}
                onRemove={(source) => {
                  removal.remove.mutate({
                    kind: 'source',
                    item: source,
                    performerId: linkOf(source.id, 'source'),
                  })
                  close()
                }}
              />
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
