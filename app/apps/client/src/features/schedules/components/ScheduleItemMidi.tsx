import { Music } from 'lucide-react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { useCanUseMusic } from '~/features/music/hooks/useCanUseMusic'
import { useSongMusic } from '~/features/song-music/hooks/useSongMusic'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { ScheduleMidiSyncModal } from './ScheduleMidiSyncModal'
import { useAnchoredPopover } from '../hooks/useAnchoredPopover'
import { useScheduleItemMidi } from '../hooks/useScheduleItemMidi'
import type { ScheduleItem } from '../types'
import { formatClock } from '../utils/formatClock'

interface ScheduleItemMidiProps {
  scheduleId: number
  item: ScheduleItem
}

const POPOVER_WIDTH = 280
const TIMES_TEXT = {
  ear: 'midi.synced',
  found: 'midi.timesFound',
  even: 'midi.splitEvenly',
} as const

/**
 * A song item's MIDI music, beside the item: use the song's own file from the
 * Music page or attach another, repeat its tune until the last verse or play
 * it once, sync its verses by ear, or remove it. When the running presentation
 * reaches the item the music plays and each verse goes up at its time.
 */
export function ScheduleItemMidi({ scheduleId, item }: ScheduleItemMidiProps) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [syncing, setSyncing] = useState(false)
  const { buttonRef, popoverRef, anchor, open, close } =
    useAnchoredPopover(POPOVER_WIDTH)
  const { upload, attachSongFile, remove, setVerseTimes, setRepeatsVerses } =
    useScheduleItemMidi(scheduleId, item.id)
  const midi = item.midi
  const canUseMusic = useCanUseMusic()
  const songMusic = useSongMusic(
    item.songId ?? 0,
    canUseMusic && !!item.songId && !!anchor,
  )
  const songFiles =
    songMusic.data?.filter(
      (file) =>
        file.format === 'midi' &&
        !file.suggestedBy &&
        file.filename !== midi?.fileName,
    ) ?? []

  const onSongFile = async (fileId: number) => {
    try {
      await attachSongFile.mutateAsync(fileId)
      showToast(t('midi.attached'), 'success')
    } catch {
      showToast(t('midi.useFailed'), 'error')
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      await upload.mutateAsync(file)
      showToast(t('midi.attached'), 'success')
    } catch {
      showToast(t('midi.notMidi'), 'error')
    }
  }

  const onRepeatsVerses = async (repeat: boolean) => {
    try {
      await setRepeatsVerses.mutateAsync(repeat)
    } catch {
      showToast(t('midi.repeatFailed'), 'error')
    }
  }

  const button =
    'rounded-lg px-2 py-1 text-sm text-fg-body hover:bg-hover disabled:opacity-50'

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          if (anchor) close()
          else open()
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        data-tooltip={t('midi.title')}
        data-testid="schedule-item-midi"
        data-attached={midi ? 'true' : undefined}
        className={`flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs tabular-nums ${
          midi
            ? 'bg-selected text-fg hover:bg-hover'
            : 'text-fg-hint hover:bg-hover'
        }`}
      >
        <Music size={12} strokeWidth={2} />
        {midi ? formatClock(midi.durationSeconds) : t('midi.short')}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".mid,.midi,.kar,audio/midi,audio/x-midi"
        className="hidden"
        data-testid="schedule-item-midi-file"
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          void onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {anchor &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={t('midi.title')}
            data-testid="schedule-item-midi-popover"
            className="fixed z-50 rounded-[10px] border border-line bg-panel p-3 shadow-popover"
            style={{ left: anchor.x, top: anchor.y, width: POPOVER_WIDTH }}
            // React events bubble out of a portal to the item row.
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-medium text-fg">{t('midi.title')}</p>
            <p className="mt-1 text-xs text-fg-hint">{t('midi.description')}</p>
            {midi && (
              <div className="mt-2 rounded-lg bg-field px-2 py-1.5 text-xs">
                <p
                  className="truncate font-medium tabular-nums text-fg-body"
                  data-testid="schedule-item-midi-name"
                >
                  {midi.fileName} · {formatClock(midi.durationSeconds)}
                </p>
                <p
                  className="text-fg-hint"
                  data-testid="schedule-item-midi-sync-state"
                  data-times={midi.timesSource}
                >
                  {t(TIMES_TEXT[midi.timesSource])}
                </p>
              </div>
            )}
            {midi && (
              <div className="mt-1">
                <SwitchRow
                  label={t('music:songs.repeatVerses')}
                  description={t('music:songs.repeatVersesHint')}
                  checked={
                    setRepeatsVerses.isPending
                      ? setRepeatsVerses.variables
                      : midi.repeatsVerses
                  }
                  onCheckedChange={onRepeatsVerses}
                  disabled={setRepeatsVerses.isPending}
                  testId="schedule-item-midi-repeats"
                />
              </div>
            )}
            {songFiles.length > 0 && (
              <div className="mt-3 text-xs">
                <p className="font-medium text-fg-label">
                  {t('midi.songMusic')}
                </p>
                {songFiles.map((file) => (
                  <div
                    key={file.fileId}
                    className="mt-1 flex items-center gap-2"
                    data-testid="schedule-item-song-music"
                  >
                    <span className="min-w-0 flex-1 truncate tabular-nums text-fg-body">
                      {file.filename}
                      {file.timing && ` · ${formatClock(file.timing.seconds)}`}
                    </span>
                    <button
                      type="button"
                      className="rounded-lg bg-field px-2.5 py-1 text-sm font-medium text-fg hover:bg-hover disabled:opacity-50"
                      disabled={attachSongFile.isPending}
                      onClick={() => void onSongFile(file.fileId)}
                      aria-label={t('midi.useNamed', { name: file.filename })}
                      data-testid="schedule-item-song-music-use"
                    >
                      {t('midi.use')}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap justify-end gap-1">
              {midi && (
                <>
                  <button
                    type="button"
                    className={button}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate()}
                    data-testid="schedule-item-midi-remove"
                  >
                    {t('midi.remove')}
                  </button>
                  {midi.timesSource === 'ear' && (
                    <button
                      type="button"
                      className={button}
                      disabled={setVerseTimes.isPending}
                      onClick={() => setVerseTimes.mutate(null)}
                      data-testid="schedule-item-midi-reset"
                    >
                      {t(
                        midi.repeatsVerses
                          ? 'midi.findTimes'
                          : 'midi.resetSync',
                      )}
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                className={button}
                disabled={upload.isPending}
                onClick={() => fileRef.current?.click()}
                data-testid="schedule-item-midi-choose"
              >
                {midi ? t('midi.replace') : t('midi.choose')}
              </button>
              {midi && (
                <button
                  type="button"
                  onClick={() => {
                    close()
                    setSyncing(true)
                  }}
                  data-testid="schedule-item-midi-sync"
                  className="rounded-lg bg-primary px-3 py-1 text-sm text-white hover:bg-indigo-700"
                >
                  {t('midi.sync')}
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
      {syncing && midi && (
        <ScheduleMidiSyncModal
          scheduleId={scheduleId}
          item={{ ...item, midi }}
          onClose={() => setSyncing(false)}
        />
      )}
    </>
  )
}
