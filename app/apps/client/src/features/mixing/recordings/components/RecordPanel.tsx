import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { InlinePanel } from './InlinePanel'
import { MultitrackChangeList } from './MultitrackChangeList'
import { RecordPanelFacts } from './RecordPanelFacts'
import { ToolError } from './ToolError'
import { UsbRoutingTable } from './UsbRoutingTable'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { DiskSpace, RecordingSettings, UsbRoutingReport } from '../types'

interface RecordPanelProps {
  disk: DiskSpace | undefined
  onClose: () => void
}

type StartAnswer =
  | ({ status: 'needs_routing' } & UsbRoutingReport)
  | { status: 'recording' }

/** The suggestions ticked to begin with: the recommended and the approved before, not the declined. */
const preselected = (report: UsbRoutingReport | undefined) =>
  new Set(
    (report?.recording?.proposals ?? [])
      .filter((p) => p.decided !== 'declined')
      .filter((p) => p.recommended || p.decided === 'approved')
      .map((p) => p.id),
  )

/**
 * Record: a name, the sound card, how long the disk lasts, and the USB
 * routing a recording changes (put back when it stops), each suggestion a
 * choice on an X Air. An inline panel, a bottom sheet on a phone.
 */
export function RecordPanel({ disk, onClose }: RecordPanelProps) {
  const { t } = useTranslation('mixing')
  const nameId = useId()
  const [name, setName] = useState('')
  const routing = useMixingTool<UsbRoutingReport>(
    'recordings',
    'usb_routing_get',
  )
  const settings = useMixingTool<RecordingSettings>(
    'recordings',
    'recording_settings',
  )
  const card = settings.data?.audioDevice
  const [asked, setAsked] = useState<UsbRoutingReport | null>(null)
  const report = asked ?? routing.data
  const [approved, setApproved] = useState<Set<string>>(new Set())
  const start = useRecordingAction<object, StartAnswer>('recording_start')

  // Ticked again only when the suggestions change, not on every read of the same ones.
  const suggestions = report?.recording?.proposals
    .map((p) => `${p.id}:${p.recommended}:${p.decided}`)
    .join()
  useEffect(() => setApproved(preselected(report)), [suggestions])

  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(approved)
    for (const id of ids) on ? next.add(id) : next.delete(id)
    setApproved(next)
  }

  const record = (mode: 'apply' | 'keep') =>
    start.mutate(
      {
        routing: mode,
        ...(name.trim() && { name: name.trim() }),
        ...(mode === 'apply' &&
          report?.recording && { approve: [...approved] }),
      },
      {
        onSuccess: (answer) => {
          if (answer.status === 'needs_routing') setAsked(answer)
          else onClose()
        },
      },
    )

  const xair = report?.recording
  const changes = xair
    ? approved.size > 0
    : (report?.multitrackChanges.length ?? 0) > 0
  const tracks = xair
    ? xair.table.filter((row) => row.track).length || xair.tracks.length
    : (card?.channels ?? 32)

  return (
    <InlinePanel
      title={t('recordings.recordPanel.title')}
      onClose={onClose}
      testId="mixing-recordings-record-panel"
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-sm font-medium text-fg">
          {t('recordings.recordPanel.name')}
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('recordings.recordPanel.namePlaceholder')}
          data-testid="mixing-recordings-record-name"
          className="h-9 rounded-[10px] bg-field px-3 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
        />
      </div>
      <RecordPanelFacts
        card={card}
        problem={settings.data?.audioDeviceProblem}
        disk={disk}
        tracks={tracks}
      />
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-fg">
          {t('recordings.routing.title')}
        </h3>
        {routing.isLoading && !report && (
          <p className="text-sm text-fg-hint">{t('recordings.loading')}</p>
        )}
        <ToolError error={routing.error} />
        {xair ? (
          <UsbRoutingTable
            rows={xair.table}
            proposals={xair.proposals}
            approved={approved}
            onToggle={toggle}
          />
        ) : (
          report && <MultitrackChangeList changes={report.multitrackChanges} />
        )}
        {xair?.missing && (
          <p className="text-sm text-fg-hint">
            {t('recordings.routing.missing', {
              labels: xair.missing.labels,
              why: xair.missing.why,
            })}
          </p>
        )}
        {changes && (
          <p className="text-sm text-fg-hint">
            {t('recordings.routing.putBack')}
          </p>
        )}
      </div>
      <ToolError error={start.error} />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          data-testid="mixing-recordings-record-apply"
          disabled={!report || start.isPending}
          onClick={() => record('apply')}
          className="max-md:h-11 max-md:flex-1"
        >
          {changes
            ? t('recordings.recordPanel.applyAndRecord')
            : t('recordings.record')}
        </Button>
        {changes && (
          <Button
            size="sm"
            variant="secondary"
            data-testid="mixing-recordings-record-keep"
            disabled={start.isPending}
            onClick={() => record('keep')}
            className="max-md:h-11 max-md:flex-1"
          >
            {t('recordings.recordPanel.keep')}
          </Button>
        )}
      </div>
    </InlinePanel>
  )
}
