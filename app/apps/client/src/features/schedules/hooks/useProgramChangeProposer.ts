import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useProgramProposalMutations } from '~/features/program-proposals/hooks/useProgramProposalMutations'
import type { ProgramChangeInput } from '~/features/program-proposals/types'
import type { ProposalTargetInput } from '~/features/proposals/types'
import { passageLabel } from '~/features/proposals/utils/passageLabel'
import type { KeyLineEditDialogHandle } from '~/features/song-key'
import { getSongById } from '~/features/songs/service'
import type { Song } from '~/features/songs/types'
import { useToast } from '~/ui/toast'
import type { PickedPassage } from '../components/BiblePassagePickerModal'
import type { ScheduleItem } from '../types'
import { scheduleItemShortTitle } from '../utils/scheduleItemShortTitle'

/** What a song or passage picked now goes to: a new item, or one's place. */
export type PickPurpose =
  | { kind: 'add'; afterItemId: number | null }
  | { kind: 'replace'; item: ScheduleItem }

const titleOf = (item: ScheduleItem) =>
  scheduleItemShortTitle(item) || item.itemType

/**
 * For who proposes changes to a program (Worship team): moving, removing,
 * swapping or adding an item and a song's key become a proposal, confirmed
 * with a note in ProposeChangeDialog; the program itself stays as it is.
 * Mount ProgramChangeProposer with what it returns.
 */
export function useProgramChangeProposer(
  scheduleId: number,
  items: ScheduleItem[],
) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const { propose } = useProgramProposalMutations()
  const [change, setChange] = useState<ProgramChangeInput | null>(null)
  const [songPick, setSongPick] = useState<PickPurpose | null>(null)
  const [passagePick, setPassagePick] = useState<PickPurpose | null>(null)
  const keyDialogRef = useRef<KeyLineEditDialogHandle>(null)
  const keyItemRef = useRef<ScheduleItem | null>(null)

  const after = useCallback(
    (afterItemId: number | null) => {
      const found = items.find((item) => item.id === afterItemId)
      return found
        ? { afterItemId: found.id, afterTitle: titleOf(found) }
        : { afterItemId: null, afterTitle: null }
    },
    [items],
  )

  const target = useCallback(
    (purpose: PickPurpose, item: ProposalTargetInput, title: string) => {
      setChange(
        purpose.kind === 'add'
          ? { kind: 'add', item, title, ...after(purpose.afterItemId) }
          : {
              kind: 'replace',
              itemId: purpose.item.id,
              title: titleOf(purpose.item),
              item,
              newTitle: title,
            },
      )
    },
    [after],
  )

  const move = useCallback(
    (oldIndex: number, newIndex: number) => {
      const moved = items[oldIndex]
      if (!moved) return
      const others = items.filter((item) => item.id !== moved.id)
      const before = newIndex > 0 ? others[newIndex - 1] : undefined
      const place = after(before?.id ?? null)
      setChange({
        kind: 'move',
        itemId: moved.id,
        title: titleOf(moved),
        ...place,
      })
    },
    [items, after],
  )

  const remove = useCallback((item: ScheduleItem) => {
    setChange({ kind: 'remove', itemId: item.id, title: titleOf(item) })
  }, [])

  const editKey = useCallback(async (item: ScheduleItem) => {
    if (item.itemType !== 'song' || !item.songId) return
    keyItemRef.current = item
    const song = await getSongById(item.songId)
    if (song) keyDialogRef.current?.open(song)
  }, [])

  const onKeyChosen = useCallback((song: Song, keyLine: string) => {
    const item = keyItemRef.current
    if (!item || !keyLine) return
    setChange({
      kind: 'key',
      itemId: item.id,
      songId: song.id,
      title: song.title,
      fromKey: song.keyLine ?? null,
      keyLine,
    })
  }, [])

  const onSongPicked = useCallback(
    async (songId: number) => {
      const purpose = songPick
      setSongPick(null)
      const song = purpose && (await getSongById(songId))
      if (purpose && song) {
        target(purpose, { kind: 'song', songId, slideIndex: null }, song.title)
      }
    },
    [songPick, target],
  )

  const onPassagePicked = useCallback(
    (passage: PickedPassage) => {
      const purpose = passagePick
      setPassagePick(null)
      if (!purpose) return
      const { bookName: _bookName, ...rest } = passage
      target(
        purpose,
        { kind: 'bible', ...rest },
        passageLabel(
          passage.bookName,
          passage.startChapter,
          passage.startVerse,
          passage.endVerse,
        ),
      )
    },
    [passagePick, target],
  )

  const send = useCallback(
    (note: string) => {
      if (!change) return
      propose.mutate(
        { scheduleId, change, note: note.trim() || undefined },
        {
          onSuccess: () => {
            setChange(null)
            showToast(t('proposals.messages.sent'), 'success')
          },
          onError: () => showToast(t('messages.error'), 'error'),
        },
      )
    },
    [change, propose, scheduleId, showToast, t],
  )

  return {
    move,
    remove,
    editKey,
    changeSong: (item: ScheduleItem) => setSongPick({ kind: 'replace', item }),
    addSong: (afterItemId: number | null) =>
      setSongPick({ kind: 'add', afterItemId }),
    addPassage: (afterItemId: number | null) =>
      setPassagePick({ kind: 'add', afterItemId }),
    dialogs: {
      scheduleId,
      change,
      isSending: propose.isPending,
      send,
      cancel: () => setChange(null),
      songPick,
      onSongPicked,
      closeSongPick: () => setSongPick(null),
      passagePick,
      onPassagePicked,
      closePassagePick: () => setPassagePick(null),
      keyDialogRef,
      onKeyChosen,
    },
  }
}

export type ProgramChangeDialogs = ReturnType<
  typeof useProgramChangeProposer
>['dialogs']
