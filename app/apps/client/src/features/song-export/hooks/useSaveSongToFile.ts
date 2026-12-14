import { useCallback, useState } from 'react'

import type { SongWithSlides } from '~/features/songs/types'
import { captureError } from '~/utils/error-handler'
import { saveFile } from '~/utils/saveFile'
import type { SaveFormat } from '../types'
import { sanitizeFilename } from '../utils'
import { generateSongFile } from '../utils/generateSongFile'

export type SaveSongOutcome = 'saved' | 'cancelled' | 'failed'

interface FileType {
  extension: string
  filterName: string
  mimeType: string
}

const FILE_TYPES: Record<SaveFormat, FileType> = {
  opensong: {
    extension: 'opensong',
    filterName: 'OpenSong',
    mimeType: 'application/xml',
  },
  pptx: {
    extension: 'pptx',
    filterName: 'PowerPoint',
    mimeType:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  pdf: { extension: 'pdf', filterName: 'PDF', mimeType: 'application/pdf' },
  docx: {
    extension: 'docx',
    filterName: 'Word',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
}

/**
 * Saves one song as a file. A failure is logged with its cause (and reaches
 * the server log); the caller shows the user a plain message.
 */
export function useSaveSongToFile() {
  const [isPending, setIsPending] = useState(false)

  const saveSong = useCallback(
    async (
      song: SongWithSlides,
      format: SaveFormat = 'opensong',
    ): Promise<SaveSongOutcome> => {
      const fileType = FILE_TYPES[format]
      setIsPending(true)
      try {
        const saved = await saveFile({
          content: await generateSongFile(song, format),
          defaultFilename: `${sanitizeFilename(song.title)}.${fileType.extension}`,
          filterName: fileType.filterName,
          extensions: [fileType.extension],
          mimeType: fileType.mimeType,
        })
        return saved === null ? 'cancelled' : 'saved'
      } catch (error) {
        captureError(error, { source: 'song-export', action: `save-${format}` })
        return 'failed'
      } finally {
        setIsPending(false)
      }
    },
    [],
  )

  return { saveSong, isPending }
}
