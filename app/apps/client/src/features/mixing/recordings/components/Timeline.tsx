import { LocateFixed } from 'lucide-react'
import { type RefObject, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { LaneHeader } from './LaneHeader'
import { LaneWaveform } from './LaneWaveform'
import { LoopBand } from './LoopBand'
import { NoteDot } from './NoteDot'
import { Playhead } from './Playhead'
import { SectionShade } from './SectionShade'
import { TimeRuler } from './TimeRuler'
import type { AddMarker } from '../hooks/useAddMarker'
import type { NoteActions } from '../hooks/useNoteActions'
import { useNoteDots } from '../hooks/useNoteDots'
import { useNoteMenu } from '../hooks/useNoteMenu'
import type { Player } from '../hooks/usePlayer'
import { useSectionDrag } from '../hooks/useSectionDrag'
import type { TimelineView } from '../hooks/useTimelineView'
import type { Recording, RecordingWaveform } from '../types'
import { isLaneDimmed } from '../utils/isLaneDimmed'
import { TIMELINE_HEAD_HEIGHT } from '../utils/timelineHeadHeight'

interface TimelineProps {
  recording: Recording
  durationMs: number
  player: Player
  view: TimelineView
  /** What scrolls, and the lanes' headers in it: `view` measures them. */
  scroller: RefObject<HTMLDivElement | null>
  headers: RefObject<HTMLDivElement | null>
  waveform: RecordingWaveform | undefined
  /** Channel choices for a lane: number and name. */
  channels: { value: number; label: string }[]
  marker: AddMarker
  noteActions: NoteActions
  /** May add, change and delete notes and markers. */
  canEdit: boolean
}

/**
 * The arrangement: a lane per track, its header beside its waveform, under
 * the loop band, the ruler and one playhead. It scrolls down through the
 * tracks and, zoomed in, sideways through the time; the headers stay in
 * place on the left, the band and the ruler on top.
 */
export function Timeline({
  recording,
  durationMs,
  player,
  view,
  scroller,
  headers,
  waveform,
  channels,
  marker,
  noteActions,
  canEdit,
}: TimelineProps) {
  const { t } = useTranslation('mixing')
  const anySolo = Object.values(player.lanes).some((lane) => lane.solo)
  const { loop, loopOn, setLoop } = player
  const drag = useSectionDrag({
    durationMs,
    section: loop,
    onSection: (section, edge) => setLoop(section, !edge || loopOn),
  })
  const section = drag.draft ?? loop
  const area = useRef<HTMLDivElement>(null)
  const noteMenu = useNoteMenu({
    recording,
    durationMs,
    area,
    positionAt: player.positionAt,
    marker,
    canEdit,
  })
  const dots = useNoteDots({
    recording,
    actions: noteActions,
    canEdit,
    onSeek: player.seek,
  })
  const wholeTake = recording.notes.filter(({ atMs }) => atMs === null)
  return (
    <div className="@container relative isolate flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        onScroll={view.onScroll}
        data-testid="mixing-recordings-timeline"
        className="min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-x-contain scrollbar-thin max-lg:max-h-[max(14rem,calc(100dvh-21rem))] max-lg:group-has-[[data-waveform-status]]/player:max-h-[max(14rem,calc(100dvh-26rem))]"
      >
        <div className={`flex ${view.zoomedWidth ? 'w-max' : ''}`}>
          <div
            ref={headers}
            className="sticky left-0 z-40 w-72 shrink-0 border-r border-line bg-panel max-md:w-[8.5rem]"
          >
            <div
              className={`sticky top-0 z-20 flex items-center border-b border-line bg-panel px-3 text-xs text-fg-hint tabular-nums ${TIMELINE_HEAD_HEIGHT}`}
            >
              {t('recordings.row.tracks', { count: recording.tracks.length })}
              {wholeTake.length > 0 && (
                <NoteDot
                  notes={wholeTake}
                  dots={dots}
                  className="relative ml-3 shrink-0"
                />
              )}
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
          <div
            ref={area}
            className={`relative ${view.zoomedWidth ? 'shrink-0' : 'min-w-0 flex-1'}`}
            style={{ width: view.zoomedWidth }}
          >
            <div
              {...noteMenu.triggerProps(null)}
              className={`sticky top-0 z-20 flex flex-col border-b border-line bg-panel ${TIMELINE_HEAD_HEIGHT}`}
            >
              <LoopBand
                durationMs={durationMs}
                loop={loop}
                loopOn={loopOn}
                onLoop={setLoop}
                drag={drag}
                visibleMs={view.visibleMs}
                positionAt={player.positionAt}
              />
              <TimeRuler
                durationMs={durationMs}
                width={view.width}
                drawn={view.drawn}
                notes={recording.notes}
                dots={dots}
                positionAt={player.positionAt}
                onScrub={player.scrub}
                onSeek={player.seek}
                canEdit={canEdit}
              />
            </div>
            {/* A finger scrolls the lanes; a mouse dragged over them selects, and a click still moves the playhead. */}
            <div
              {...drag.handlers({ touch: false })}
              data-testid="mixing-recordings-lanes"
              className="relative select-none"
            >
              {recording.tracks.map((track) => {
                const lane = player.lanes[track.index]
                return (
                  <LaneWaveform
                    key={track.index}
                    index={track.index}
                    name={track.name}
                    peaks={waveform?.tracks[track.index]}
                    width={view.width}
                    drawn={view.drawn}
                    dimmed={lane ? isLaneDimmed(lane, anySolo) : false}
                    notes={recording.notes.filter(
                      (note) => note.track === track.index,
                    )}
                    dots={dots}
                    durationMs={durationMs}
                    onSeek={player.seek}
                    noteMenu={noteMenu.triggerProps(track)}
                  />
                )
              })}
              {section && (
                <SectionShade
                  section={section}
                  durationMs={durationMs}
                  on={loopOn || drag.draft !== null}
                />
              )}
            </div>
            <Playhead positionAt={player.positionAt} durationMs={durationMs} />
          </div>
        </div>
      </div>
      {noteMenu.element}
      {dots.element}
      {/* Over the timeline's corner, or the screen's while the timeline goes on below it. */}
      {view.away && (
        <button
          type="button"
          onClick={view.toPlayhead}
          data-testid="mixing-recordings-to-playhead"
          className="sticky bottom-4 z-50 mr-4 -mt-13 mb-4 flex h-9 items-center gap-2 self-end rounded-lg border border-line-strong bg-raised px-3 text-sm font-medium text-fg hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:-mt-15 max-md:h-11"
        >
          <LocateFixed strokeWidth={1.5} className="h-4 w-4" />
          {t('recordings.player.toPlayhead')}
        </button>
      )}
    </div>
  )
}
