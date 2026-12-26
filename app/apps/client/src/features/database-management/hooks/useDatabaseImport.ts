import { useCallback, useState } from 'react'

import { fetcher } from '~/utils/fetcher'
import { HEAVY_JOB_TIMEOUT_MS } from '~/utils/heavyJobTimeout'
import { pickPath } from '~/utils/pickPath'

export interface ImportOptions {
  songs: boolean
  bible: boolean
  schedules: boolean
  configurations: boolean
  /** When true, copies the entire database and runs migrations to update schema */
  copyAndMigrate?: boolean
}

interface ImportResult {
  success: boolean
  message: string
  requiresRestart: boolean
  error?: string
}

interface ApiImportResponse {
  data?: ImportResult
  error?: string
}

/**
 * Hook for importing a database from a user-selected file
 */
export function useDatabaseImport() {
  const [isPending, setIsPending] = useState(false)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)

  const selectFile = useCallback(async (): Promise<string | null> => {
    const selected = await pickPath({
      kind: 'file',
      filterName: 'SQLite Database',
      extensions: ['db', 'sqlite'],
    })

    if (selected) {
      setSelectedPath(selected)
      return selected
    }

    setSelectedPath(null)
    return null
  }, [])

  const importDatabase = useCallback(
    async (
      sourcePath: string,
      options?: ImportOptions,
    ): Promise<{
      success: boolean
      requiresRestart?: boolean
      error?: string
    }> => {
      setIsPending(true)

      try {
        const response = await fetcher<ApiImportResponse>(
          '/api/database/import',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sourcePath, options }),
            timeout: HEAVY_JOB_TIMEOUT_MS,
          },
        )

        if (response.error) {
          return { success: false, error: response.error }
        }

        return {
          success: true,
          requiresRestart: response.data?.requiresRestart,
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        }
      } finally {
        setIsPending(false)
        setSelectedPath(null)
      }
    },
    [],
  )

  return { selectFile, importDatabase, isPending, selectedPath }
}
