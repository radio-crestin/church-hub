import { useMutation, useQueryClient } from '@tanstack/react-query'

import {
  removeScheduleItemMidi,
  setScheduleItemMidiRepeatsVerses,
  setScheduleItemMidiVerseTimes,
  setScheduleItemSongMusic,
  uploadScheduleItemMidi,
} from '../service'

/**
 * Attaching, syncing and removing a song item's MIDI file; each refetches
 * the presentation, so the item shows its new state.
 */
export function useScheduleItemMidi(scheduleId: number, itemId: number) {
  const queryClient = useQueryClient()
  const onSettled = () =>
    queryClient.invalidateQueries({ queryKey: ['schedule', scheduleId] })

  const upload = useMutation({
    mutationFn: (file: File) =>
      uploadScheduleItemMidi(scheduleId, itemId, file),
    onSettled,
  })
  const attachSongFile = useMutation({
    mutationFn: (fileId: number) =>
      setScheduleItemSongMusic(scheduleId, itemId, fileId),
    onSettled,
  })
  const remove = useMutation({
    mutationFn: () => removeScheduleItemMidi(scheduleId, itemId),
    onSettled,
  })
  const setVerseTimes = useMutation({
    mutationFn: (verseTimes: number[] | null) =>
      setScheduleItemMidiVerseTimes(scheduleId, itemId, verseTimes),
    onSettled,
  })
  const setRepeatsVerses = useMutation({
    mutationFn: (repeat: boolean) =>
      setScheduleItemMidiRepeatsVerses(scheduleId, itemId, repeat),
    onSettled,
  })
  return { upload, attachSongFile, remove, setVerseTimes, setRepeatsVerses }
}
