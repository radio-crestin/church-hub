import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AlignPanel } from './AlignPanel'
import { IncompleteText } from './IncompleteText'
import { LaneHeader } from './LaneHeader'
import { LaneWaveform } from './LaneWaveform'
import { LoopBand } from './LoopBand'
import { NotesList } from './NotesList'
import { Playhead } from './Playhead'
import { TimeRuler } from './TimeRuler'
import { ToolError } from './ToolError'
import { Transport } from './Transport'
import { WaveformStatus } from './WaveformStatus'
import { useElementWidth } from '../hooks/useElementWidth'
import { usePlayer } from '../hooks/usePlayer'
import { useRecordingWaveform } from '../hooks/useRecordingWaveform'
import { useViewKey } from '../hooks/useViewKey'
import type { PlaybackState, Recording } from '../types'
import { isLaneDimmed } from '../utils/isLaneDimmed'
import { recordingName } from '../utils/recordingName'
import { TIMELINE_HEAD_HEIGHT } from '../utils/timelineHeadHeight'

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
 * The selected recording as an arrangement: the transport, a ruler to scrub
 * and choose a loop on, a lane per track (header with M/S and its channel,
 * the waveform beside it) under one playhead, then its notes.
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
  const timeline = useRef<HTMLDivElement>(null)
  const width = useElementWidth(timeline)
  const finished =
    recording.status === 'done' || recording.status === 'interrupted'
  const waveform = useRecordingWaveform(recording.id, finished)
  const anySolo = Object.values(player.lanes).some((lane) => lane.solo)
  const durationMs = Math.max(1, recording.durationMs)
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
      aria-label={t('recordings.player.title', {
        name: recordingName(recording, t),
      })}
      data-testid="mixing-recordings-player"
      className="flex min-h-[24rem] min-w-0 flex-1 flex-col rounded-xl border border-line bg-panel lg:min-h-0"
    >
      <Transport
        player={player}
        title={recordingName(recording, t)}
        durationMs={recording.durationMs}
        blocked={blocked}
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
        <ToolError error={player.error ?? waveform.error} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin max-lg:max-h-[70dvh]">
        <div className="flex">
          <div className="w-72 shrink-0 border-r border-line max-md:w-[8.5rem]">
            <div
              className={`sticky top-0 z-20 flex items-center border-b border-line bg-panel px-3 text-xs text-fg-hint tabular-nums ${TIMELINE_HEAD_HEIGHT}`}
            >
              {t('recordings.row.tracks', { count: recording.tracks.length })}
            </div>
            {recording.tracks.map((track) => {
              const lane = player.lanes[track.index]
              if (!lane) return null
              return (
                <LaneHeader
                  key={track.index}
                  track={track}
                  lane={lane}
                  channels={channels}
                  dimmed={isLaneDimmed(lane, anySolo)}
                  onChange={(change) => player.setLane(track.index, change)}
                />
              )
            })}
          </div>
          <div ref={timeline} className="relative min-w-0 flex-1">
            <div
              className={`sticky top-0 z-20 flex flex-col border-b border-line bg-panel ${TIMELINE_HEAD_HEIGHT}`}
            >
              <LoopBand
                durationMs={durationMs}
                loop={player.loop}
                loopOn={player.loopOn}
                onLoop={player.setLoop}
                positionAt={player.positionAt}
              />
              <TimeRuler
                durationMs={durationMs}
                width={width}
                notes={recording.notes}
                positionAt={player.positionAt}
                onScrub={player.scrub}
                onSeek={player.seek}
              />
            </div>
            {recording.tracks.map((track) => {
              const lane = player.lanes[track.index]
              return (
                <LaneWaveform
                  key={track.index}
                  name={track.name}
                  peaks={waveform.data?.tracks[track.index]}
                  dimmed={lane ? isLaneDimmed(lane, anySolo) : false}
                  notes={recording.notes.filter(
                    (note) => note.track === track.index && note.atMs !== null,
                  )}
                  durationMs={durationMs}
                  onSeek={player.seek}
                />
              )
            })}
            {player.loop && player.loopOn && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 z-10 bg-fg/5"
                style={{
                  left: `${(player.loop.startMs / durationMs) * 100}%`,
                  width: `${((player.loop.endMs - player.loop.startMs) / durationMs) * 100}%`,
                }}
              />
            )}
            <Playhead positionAt={player.positionAt} durationMs={durationMs} />
          </div>
        </div>
        {!finished && (
          <p className="px-3 py-3 text-sm text-fg-hint">
            {t('recordings.player.notFinished')}
          </p>
        )}
      </div>
      <NotesList
        recording={recording}
        canEdit={canControl}
        onSeek={player.seek}
        positionAt={player.positionAt}
      />
    </section>
  )
}
