import { useQueryClient } from '@tanstack/react-query'
import i18n from 'i18next'
import { useCallback, useState } from 'react'

import { pickFile } from '~/utils/pickFile'
import type { ExportedScheduleItem } from '../../schedule-export/types'
import {
  addItemToSchedule,
  upsertSchedule,
} from '../../schedules/service/schedules'
import { searchSongs, upsertSong } from '../../songs/service/songs'
import type { SlideInput } from '../../songs/types'
import type { ImportScheduleResult } from '../types'
import { parseChurchProgram } from '../utils/parseChurchProgram'

export function useImportScheduleFromFile() {
  const [isPending, setIsPending] = useState(false)
  const queryClient = useQueryClient()

  const importSchedule =
    useCallback(async (): Promise<ImportScheduleResult> => {
      const file = await pickFile(['churchprogram'])
      if (file === null) {
        return { success: false, cancelled: true }
      }

      setIsPending(true)
      try {
        const jsonContent = await file.text()

        const parseResult = parseChurchProgram(jsonContent)
        if (!parseResult.success || !parseResult.data) {
          return { success: false, error: parseResult.error }
        }

        const programData = parseResult.data

        // Create the schedule
        const scheduleResult = await upsertSchedule({
          title: programData.schedule.title,
          description: programData.schedule.description,
        })

        if (!scheduleResult.success || !scheduleResult.data) {
          return {
            success: false,
            error:
              scheduleResult.error ?? i18n.t('schedules:messages.importError'),
          }
        }

        const scheduleId = scheduleResult.data.id
        let songsCreated = 0

        // Process items in order
        for (const item of programData.items.sort(
          (a, b) => a.sortOrder - b.sortOrder,
        )) {
          await processScheduleItem(scheduleId, item, () => {
            songsCreated++
          })
        }

        // Invalidate queries to refresh the UI
        await queryClient.invalidateQueries({ queryKey: ['schedules'] })
        await queryClient.invalidateQueries({ queryKey: ['songs'] })

        return {
          success: true,
          scheduleId,
          songsCreated,
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        }
      } finally {
        setIsPending(false)
      }
    }, [queryClient])

  return { importSchedule, isPending }
}

async function processScheduleItem(
  scheduleId: number,
  item: ExportedScheduleItem,
  onSongCreated: () => void,
): Promise<void> {
  if (item.itemType === 'slide') {
    // Add standalone slide
    await addItemToSchedule(scheduleId, {
      slideType: item.slideType,
      slideContent: item.slideContent,
      note: item.note,
    })
    return
  }

  // Song item
  if (!item.song) return

  // Search for existing song by title
  const searchResults = await searchSongs(item.song.title)
  const exactMatch = searchResults.find(
    (s) => s.title.toLowerCase() === item.song!.title.toLowerCase(),
  )

  let songId: number

  if (exactMatch) {
    songId = exactMatch.id
  } else {
    // Create new song
    const slides: SlideInput[] = item.song.slides.map((slide) => ({
      content: slide.content,
      sortOrder: slide.sortOrder,
      label: slide.label,
    }))

    const songResult = await upsertSong({
      title: item.song.title,
      author: item.song.author,
      copyright: item.song.copyright,
      ccli: item.song.ccli,
      keyLine: item.song.key,
      tempo: item.song.tempo,
      slides,
    })

    if (!songResult.success || !songResult.data) {
      throw new Error(
        i18n.t('schedules:files.createSong', { title: item.song.title }),
      )
    }

    songId = songResult.data.id
    onSongCreated()
  }

  // Add song to schedule
  await addItemToSchedule(scheduleId, { songId, note: item.note })
}
