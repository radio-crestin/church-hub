import i18n from 'i18next'
import { useCallback, useState } from 'react'

import { pickFile } from '~/utils/pickFile'
import type { ChurchProgramData } from '../types'
import { parseChurchProgram } from '../utils/parseChurchProgram'
import { parseMarkdownProgram } from '../utils/parseMarkdownProgram'

export interface LoadScheduleResult {
  success: boolean
  cancelled?: boolean
  data?: ChurchProgramData
  error?: string
}

/** A saved presentation, or a Markdown list (such as a Marcaje export). */
const EXTENSIONS = ['churchprogram', 'json', 'md', 'markdown']

interface OpenedFile {
  content: string
  name: string
}

/** A Markdown file becomes a presentation of its songs, passages and notes. */
function parseFile(file: OpenedFile) {
  const markdown = file.name.match(/^(.*)\.(?:md|markdown)$/i)
  if (markdown) {
    return {
      success: true,
      data: parseMarkdownProgram(file.content, markdown[1]),
    }
  }
  return parseChurchProgram(file.content)
}

/**
 * Hook for loading a schedule from a .churchprogram file, or from a Markdown
 * list of songs, Bible passages and notes
 */
export function useLoadScheduleFromFile() {
  const [isPending, setIsPending] = useState(false)

  const loadSchedule = useCallback(async (): Promise<LoadScheduleResult> => {
    setIsPending(true)

    try {
      const picked = await pickFile(EXTENSIONS)
      if (picked === null) {
        return { success: false, cancelled: true }
      }
      const file = { content: await picked.text(), name: picked.name }

      const parseResult = parseFile(file)

      if (!parseResult.success) {
        return {
          success: false,
          error: parseResult.error ?? i18n.t('schedules:files.invalid'),
        }
      }

      return { success: true, data: parseResult.data }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }
    } finally {
      setIsPending(false)
    }
  }, [])

  return { loadSchedule, isPending }
}
