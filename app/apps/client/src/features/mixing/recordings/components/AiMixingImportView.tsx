import { Hourglass } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Checkbox } from '~/ui/checkbox'
import { AiMixingRecordingRow } from './AiMixingRecordingRow'
import { ToolError } from './ToolError'
import { MixingNotice } from '../../components/MixingNotice'
import { planText } from '../../utils/planText'
import { useAiMixingRecordings } from '../hooks/useAiMixingRecordings'
import { useRecordingAction } from '../hooks/useRecordingAction'
import { formatBytes } from '../utils/formatBytes'

interface AiMixingImportViewProps {
  /** A folder copied from another computer; undefined: AI Mixing's own on this one. */
  folder: string | undefined
  onBack: () => void
  onImported: () => void
}

/**
 * AI Mixing's recordings to bring: all those not here yet are chosen, so one
 * press brings them; the space they need beside what is free; and why nothing
 * can be imported now, while a service is live or a recording runs.
 */
export function AiMixingImportView({
  folder,
  onBack,
  onImported,
}: AiMixingImportViewProps) {
  const { t, i18n } = useTranslation('mixing')
  const scan = useAiMixingRecordings(folder)
  const start = useRecordingAction<{ folder?: string; ids: string[] }>(
    'recording_import_ai_mixing',
  )
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set())
  const recordings = scan.data?.recordings ?? []
  const free = scan.data?.freeBytes ?? 0
  const hold = scan.data?.hold ?? null
  const news = recordings.filter((r) => r.state === 'new')
  const chosen = news.filter((r) => !left.has(r.id))
  const bytes = chosen.reduce((sum, r) => sum + r.bytes, 0)
  const fits = bytes <= free
  const silent = recordings.filter((r) => r.state === 'silent').length

  const choose = (id: string, selected: boolean) => {
    const next = new Set(left)
    if (selected) next.delete(id)
    else next.add(id)
    setLeft(next)
  }

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <p className="text-sm text-fg-hint">{t('recordings.aiMixing.hint')}</p>
      {folder && <p className="truncate text-sm text-fg-hint">{folder}</p>}
      <ToolError error={scan.error} />
      {scan.isLoading && (
        <p className="text-sm text-fg-hint">
          {t('recordings.aiMixing.looking')}
        </p>
      )}
      {scan.data && (
        <>
          {hold && (
            <MixingNotice
              icon={Hourglass}
              testId="mixing-recordings-ai-mixing-hold"
            >
              {planText(hold, t)}
            </MixingNotice>
          )}
          {news.length > 1 && (
            <Checkbox
              label={t('recordings.aiMixing.all')}
              checked={chosen.length === news.length}
              onCheckedChange={(all) =>
                setLeft(new Set(all ? [] : news.map((r) => r.id)))
              }
              className="px-3 max-md:min-h-11"
            />
          )}
          {silent > 0 && (
            <p
              data-testid="mixing-recordings-ai-mixing-left-out"
              className="text-sm text-warning"
            >
              {t('recordings.aiMixing.leftOut', { count: silent })}
            </p>
          )}
          <ul
            aria-label={t('recordings.aiMixing.title')}
            data-testid="mixing-recordings-ai-mixing-list"
            className="flex max-h-80 flex-col overflow-y-auto rounded-lg border border-line scrollbar-thin"
          >
            {recordings.length === 0 && (
              <li className="px-3 py-3 text-sm text-fg-hint">
                {t('recordings.aiMixing.none')}
              </li>
            )}
            {recordings.map((recording) => (
              <AiMixingRecordingRow
                key={recording.id}
                recording={recording}
                selected={recording.state === 'new' && !left.has(recording.id)}
                onSelect={(selected) => choose(recording.id, selected)}
              />
            ))}
          </ul>
          <ToolError error={start.error} />
          <div className="flex flex-wrap items-center gap-2">
            <p
              data-testid="mixing-recordings-ai-mixing-space"
              className={`min-w-0 flex-1 text-sm tabular-nums max-md:basis-full ${fits ? 'text-fg-hint' : 'text-warning'}`}
            >
              {t(
                fits
                  ? 'recordings.aiMixing.space'
                  : 'recordings.aiMixing.noSpace',
                {
                  size: formatBytes(bytes, i18n.language),
                  free: formatBytes(free, i18n.language),
                },
              )}
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={onBack}
              className="max-md:h-11"
            >
              {t('recordings.import.back')}
            </Button>
            <Button
              size="sm"
              data-testid="mixing-recordings-ai-mixing-start"
              disabled={
                start.isPending || chosen.length === 0 || !fits || hold !== null
              }
              onClick={() =>
                start.mutate(
                  { folder, ids: chosen.map((r) => r.id) },
                  { onSuccess: onImported },
                )
              }
              className="max-md:h-11 max-md:flex-1"
            >
              {t('recordings.aiMixing.start', { count: chosen.length })}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
