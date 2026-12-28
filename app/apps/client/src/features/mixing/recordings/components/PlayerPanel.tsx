import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AlignPanel } from './AlignPanel'
import { IncompleteText } from './IncompleteText'
import { Timeline } from './Timeline'
import { ToolError } from './ToolError'
import { Transport } from './Transport'
import { WaveformStatus } from './WaveformStatus'
import { useAddMarker } from '../hooks/useAddMarker'
import { useNoteActions } from '../hooks/useNoteActions'
import { useNoteMenu } from '../hooks/useNoteMenu'
import { usePlayer } from '../hooks/usePlayer'
import { useRecordingWaveform } from '../hooks/useRecordingWaveform'
import { useShowWhenOpened } from '../hooks/useShowWhenOpened'
import { useTimelineView } from '../hooks/useTimelineView'
import { useViewKey } from '../hooks/useViewKey'
import type { PlaybackState, Recording } from '../types'
import { recordingName } from '../utils/recordingName'

interface PlayerPanelProps {
  recording: Recording
  /** What plays through the console now. */
  playing: PlaybackState | null
  /** Channel choices for a lane: number and name. */
  channels: { value: number; label: string }[]
  /** Why it can't play now; null: it can. */
  playBlocked: string | null
  canControl: boolean
}

/**
 * The selected recording as an arrangement: the transport and the timeline (a
 * ruler to scrub and choose a loop on, a lane per track, its notes as dots).
 */
export function PlayerPanel({
  recording,
  playing,
  channels,
  playBlocked,
  canControl,
}: PlayerPanelProps) {
  const { t } = useTranslation('mixing')
  const player = usePlayer(recording, playing)
  const noteActions = useNoteActions(recording.id)
  const panel = useRef<HTMLElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const headers = useRef<HTMLDivElement>(null)
  useShowWhenOpened(panel)
  const finished =
    recording.status === 'done' || recording.status === 'interrupted'
  const waveform = useRecordingWaveform(recording.id, finished)
  const durationMs = Math.max(1, recording.durationMs)
  const view = useTimelineView({
    durationMs,
    positionAt: player.positionAt,
    scroller,
    headers,
    area: panel,
  })
  const marker = useAddMarker(recording)
  const area = useRef<HTMLDivElement>(null)
  const noteMenu = useNoteMenu({
    recording,
    durationMs,
    area,
    positionAt: player.positionAt,
    marker,
    canEdit: canControl,
  })
  const blocked = finished ? playBlocked : t('recordings.player.notFinished')
  const [aligning, setAligning] = useState(false)
  const canAlign = finished && recording.tracks.length > 1
  useViewKey(
    ' ',
    blocked === null && !player.busy
      ? player.status === 'playing'
        ? player.pause
        : player.play
      : undefined,
  )

  return (
    <section
      ref={panel}
      aria-label={t('recordings.player.title', {
        name: recordingName(recording, t),
      })}
      data-testid="mixing-recordings-player"
      className="group/player flex min-h-[24rem] min-w-0 flex-1 flex-col rounded-xl border border-line bg-panel lg:min-h-0"
    >
      <Transport
        player={player}
        title={recordingName(recording, t)}
        durationMs={recording.durationMs}
        blocked={blocked}
        view={view}
        addNotes={canControl ? { marker, noteMenu } : undefined}
        align={
          canAlign
            ? { open: aligning, onToggle: () => setAligning(!aligning) }
            : undefined
        }
      />
      <IncompleteText recording={recording} />
      <WaveformStatus
        waveform={waveform.data}
        tracks={recording.tracks.length}
      />
      {canAlign && aligning && (
        <AlignPanel
          recording={recording}
          player={player}
          canControl={canControl}
          onClose={() => setAligning(false)}
        />
      )}
      <div className="px-3 empty:hidden">
        <ToolError
          error={
            player.error ?? marker.error ?? noteActions.error ?? waveform.error
          }
        />
      </div>
      <Timeline
        recording={recording}
        durationMs={durationMs}
        player={player}
        view={view}
        scroller={scroller}
        headers={headers}
        waveform={waveform.data}
        channels={channels}
        area={area}
        noteMenu={noteMenu}
        noteActions={noteActions}
        canEdit={canControl}
      />
      {!finished && (
        <p className="border-t border-line px-3 py-3 text-sm text-fg-hint">
          {t('recordings.player.notFinished')}
        </p>
      )}
    </section>
  )
}
