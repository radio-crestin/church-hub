import i18n from 'i18next'
import { useCallback, useState } from 'react'

import { isMobile, isTauri } from '~/config'
import type { SongWithSlides } from '~/features/songs/types'
import { saveFile } from '~/utils/saveFile'
import { type FolderFile, saveFilesToFolder } from '~/utils/saveFilesToFolder'
import { fetchSongsForExport } from '../service'
import type { ExportOptions, ExportProgress, ExportResult } from '../types'
import { folderEntryName } from '../utils/folderEntryName'
import { generateSongFile } from '../utils/generateSongFile'

// Batch size for parallel processing
const PARALLEL_BATCH_SIZE = 10

/**
 * Process songs in parallel batches
 */
async function processSongsInBatches<T>(
  songs: SongWithSlides[],
  processor: (song: SongWithSlides) => Promise<T>,
  onProgress: (current: number, total: number, currentSong?: string) => void,
): Promise<T[]> {
  const results: T[] = []
  let processed = 0

  for (let i = 0; i < songs.length; i += PARALLEL_BATCH_SIZE) {
    const batch = songs.slice(i, i + PARALLEL_BATCH_SIZE)
    const batchResults = await Promise.all(
      batch.map(async (song) => {
        const result = await processor(song)
        processed++
        onProgress(processed, songs.length, song.title)
        return result
      }),
    )
    results.push(...batchResults)
  }

  return results
}

async function zipFiles(files: FolderFile[]): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  for (const { path, content } of files) zip.file(path, content)
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
}

const cancelled: ExportResult = {
  success: false,
  cancelled: true,
  songCount: 0,
  filename: '',
}

/**
 * Hook for exporting songs to OpenSong XML or PPTX format: one ZIP, or (in
 * the desktop app) a folder with a subfolder per category.
 */
export function useExportSongs() {
  const [isPending, setIsPending] = useState(false)
  const [progress, setProgress] = useState<ExportProgress | null>(null)

  /** Every song of the export as a file in its category's folder. */
  const songFiles = useCallback(
    async ({ categoryId, fileFormat }: ExportOptions) => {
      setProgress({ phase: 'fetching', current: 0, total: 0 })
      const songs = await fetchSongsForExport(categoryId)

      setProgress({ phase: 'generating', current: 0, total: songs.length })
      return processSongsInBatches(
        songs,
        async (song): Promise<FolderFile> => {
          const folder = folderEntryName(
            song.category?.name ?? '',
            'Uncategorized',
          )
          const name = folderEntryName(song.title, `Song ${song.id}`)
          return {
            path: `${folder}/${name}.${fileFormat}`,
            content: await generateSongFile(song, fileFormat),
          }
        },
        (current, total, currentSong) => {
          setProgress({ phase: 'generating', current, total, currentSong })
        },
      )
    },
    [],
  )

  const exportSongs = useCallback(
    async (options: ExportOptions): Promise<ExportResult> => {
      const toFolder = options.destination === 'folder'
      if (toFolder && (!isTauri() || isMobile())) {
        return {
          success: false,
          songCount: 0,
          filename: '',
          error: i18n.t('songs:exportFiles.desktop'),
        }
      }

      setIsPending(true)
      try {
        const files = await songFiles(options)
        if (files.length === 0) {
          return {
            success: false,
            songCount: 0,
            filename: '',
            error: i18n.t('songs:exportFiles.empty'),
          }
        }

        let filename: string | null
        if (toFolder) {
          setProgress({ phase: 'writing', current: 0, total: files.length })
          filename = await saveFilesToFolder(
            files,
            i18n.t('songs:exportFiles.folder'),
          )
        } else {
          setProgress({ phase: 'zipping', current: 0, total: files.length })
          const zip = await zipFiles(files)
          setProgress({ phase: 'saving', current: 0, total: 1 })
          const date = new Date().toISOString().split('T')[0]
          filename = await saveFile({
            content: zip,
            defaultFilename: `songs-export-${date}.zip`,
            filterName: i18n.t('schedules:files.zip'),
            extensions: ['zip'],
            mimeType: 'application/zip',
          })
        }
        if (filename === null) return cancelled

        return { success: true, songCount: files.length, filename }
      } catch (error) {
        return {
          success: false,
          songCount: 0,
          filename: '',
          error: error instanceof Error ? error.message : String(error),
        }
      } finally {
        setIsPending(false)
        setProgress(null)
      }
    },
    [songFiles],
  )

  return { exportSongs, isPending, progress }
}
