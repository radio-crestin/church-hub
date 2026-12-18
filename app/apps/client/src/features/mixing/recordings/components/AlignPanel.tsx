import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { Button, HeaderIconButton } from '~/ui/button'
import { NativeSelect } from '~/ui/select'
import { AlignResultView } from './AlignResultView'
import { ToolError } from './ToolError'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import { useAlignTracks } from '../hooks/useAlignTracks'
import type { Player } from '../hooks/usePlayer'
import type { Recording } from '../types'
import { alignWindow } from '../utils/alignWindow'
import { formatDuration } from '../utils/formatDuration'

interface AlignPanelProps {
  recording: Recording
  player: Player
  canControl: boolean
  onClose: () => void
}

/**
 * Two mics on one source lined up from the recording: pick the tracks, measure
 * over the loop (or 5 s from the playhead), see how late and whether upside
 * down, and apply the console values as one change Undo takes back.
 */
export function AlignPanel({
  recording,
  player,
  canControl,
  onClose,
}: AlignPanelProps) {
  const { t } = useTranslation('mixing')
  const tracks = recording.tracks.map((track) => ({
    value: String(track.index),
    label: `${track.index} · ${track.name}`,
  }))
  const [trackA, setTrackA] = useState(tracks[0]?.value ?? '')
  const [trackB, setTrackB] = useState(tracks[1]?.value ?? '')
  const [measured, setMeasured] = useState<{ fromMs: number; toMs: number }>()
  const { measure, apply } = useAlignTracks()
  const undo = useUndoMixChange()
  useCloseOnEscape(true, onClose)

  const input = () => ({
    recordingId: recording.id,
    trackA: Number(trackA),
    trackB: Number(trackB),
    ...(measured ?? { fromMs: 0, toMs: 0 }),
  })
  const run = () => {
    const window = alignWindow(
      player.loopOn ? player.loop : null,
      player.positionAt(performance.now()),
      recording.durationMs,
    )
    setMeasured(window)
    apply.reset()
    measure.mutate({
      recordingId: recording.id,
      trackA: Number(trackA),
      trackB: Number(trackB),
      ...window,
    })
  }
  const groupId = apply.data?.applied?.groupId
  const result = measure.isPending ? undefined : measure.data

  return (
    <section
      aria-label={t('recordings.align.title')}
      data-testid="mixing-recordings-align"
      className="flex flex-col gap-3 border-b border-line px-3 py-3"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium text-fg">
            {t('recordings.align.title')}
          </h3>
          <p className="text-sm text-fg-hint">{t('recordings.align.hint')}</p>
        </div>
        <HeaderIconButton
          label={t('recordings.close', { panel: t('recordings.align.title') })}
          onClick={onClose}
        >
          <X strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 max-md:grid-cols-1">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-fg-label">
          {t('recordings.align.trackA')}
          <NativeSelect
            id="mixing-align-a"
            value={trackA}
            options={tracks}
            onChange={setTrackA}
            testId="mixing-recordings-align-a"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs text-fg-label">
          {t('recordings.align.trackB')}
          <NativeSelect
            id="mixing-align-b"
            value={trackB}
            options={tracks}
            onChange={setTrackB}
            testId="mixing-recordings-align-b"
          />
        </label>
        <Button
          variant="secondary"
          data-testid="mixing-recordings-align-measure"
          disabled={trackA === trackB || measure.isPending}
          onClick={run}
          className="max-md:h-11"
        >
          {measure.isPending
            ? t('recordings.align.measuring')
            : t('recordings.align.measure')}
        </Button>
      </div>
      <p className="text-xs text-fg-hint">
        {player.loop && player.loopOn
          ? t('recordings.align.overLoop')
          : t('recordings.align.overPlayhead')}
        {measured &&
          ` · ${t('recordings.align.measured', {
            from: formatDuration(measured.fromMs, true),
            to: formatDuration(measured.toMs, true),
          })}`}
      </p>
      <ToolError error={measure.error ?? apply.error} />
      {result && (
        <AlignResultView
          result={result}
          applied={groupId !== undefined}
          canApply={canControl}
          busy={apply.isPending || undo.isPending}
          onApply={() =>
            apply.mutate({ ...input(), apply: true, userAgreed: true })
          }
          onUndo={() => {
            if (groupId)
              undo.mutate(
                { target: { groupId } },
                { onSuccess: () => apply.reset() },
              )
          }}
        />
      )}
    </section>
  )
}
