import i18n from 'i18next'
import { useCallback, useState } from 'react'

import { saveFile } from '~/utils/saveFile'
import type { ScheduleWithItems } from '../../schedules/types'
import { sanitizeFilename } from '../../song-export/utils'
import type { ScheduleExportFormat } from '../types'
import {
  generateChurchProgramJson,
  generateScheduleZip,
  serializeChurchProgram,
} from '../utils'

export interface SaveScheduleResult {
  success: boolean
  cancelled?: boolean
  filePath?: string
  error?: string
}

interface FileTypeConfig {
  extension: string
  filterName: string
  mimeType: string
}

function getFileTypeConfig(format: ScheduleExportFormat): FileTypeConfig {
  switch (format) {
    case 'pptx':
      return {
        extension: 'zip',
        filterName: i18n.t('schedules:files.zip'),
        mimeType: 'application/zip',
      }
    case 'churchprogram':
    default:
      return {
        extension: 'churchprogram',
        filterName: i18n.t('schedules:export.formats.churchprogram.name'),
        mimeType: 'application/json',
      }
  }
}

/** The presentation as a file: its songs' slides zipped, or a .churchprogram. */
async function generateScheduleFile(
  schedule: ScheduleWithItems,
  format: ScheduleExportFormat,
): Promise<Uint8Array> {
  if (format === 'pptx') {
    const zip = await generateScheduleZip(schedule)
    return new Uint8Array(await zip.arrayBuffer())
  }
  return new TextEncoder().encode(
    serializeChurchProgram(generateChurchProgramJson(schedule)),
  )
}

export function useSaveScheduleToFile() {
  const [isPending, setIsPending] = useState(false)

  const saveSchedule = useCallback(
    async (
      schedule: ScheduleWithItems,
      format: ScheduleExportFormat = 'churchprogram',
    ): Promise<SaveScheduleResult> => {
      const fileConfig = getFileTypeConfig(format)

      setIsPending(true)
      try {
        const filePath = await saveFile({
          content: await generateScheduleFile(schedule, format),
          defaultFilename: `${sanitizeFilename(schedule.title)}.${fileConfig.extension}`,
          filterName: fileConfig.filterName,
          extensions: [fileConfig.extension],
          mimeType: fileConfig.mimeType,
        })
        if (filePath === null) return { success: false, cancelled: true }
        return { success: true, filePath }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        }
      } finally {
        setIsPending(false)
      }
    },
    [],
  )

  return { saveSchedule, isPending }
}
