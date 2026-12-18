import { type DragEvent, useCallback, useRef, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { uploadDroppedFile } from '../service/uploadDroppedFile'

const logger = createLogger('mixing:terminals')

interface DroppedFiles {
  /** Files are dragged over the terminal now. */
  dragging: boolean
  /** How many are being sent. */
  uploading: number
  /** The name of the one that couldn't be sent. */
  failed: string | null
  /** For the terminal's screen. */
  handlers: {
    onDragEnter: (event: DragEvent) => void
    onDragOver: (event: DragEvent) => void
    onDragLeave: (event: DragEvent) => void
    onDrop: (event: DragEvent) => void
  }
  /** Files pasted (a screenshot): sent the same way. */
  give: (files: File[]) => void
}

const hasFiles = (event: DragEvent) =>
  Array.from(event.dataTransfer.types).includes('Files')

/**
 * Files dropped, pasted or attached on a session: each is saved in its
 * session's folder, then `onSaved` gets their paths (a terminal types them
 * in, a conversation attaches them to the message). Only where `enabled`
 * (who may type).
 */
export function useDroppedFiles(
  terminalId: string,
  enabled: boolean,
  onSaved: (paths: string[]) => void,
): DroppedFiles {
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(0)
  const [failed, setFailed] = useState<string | null>(null)
  // dragenter and dragleave fire for every child crossed: count them.
  const depth = useRef(0)

  const give = useCallback(
    async (files: File[]) => {
      if (!enabled || files.length === 0) return
      setFailed(null)
      setUploading(files.length)
      const paths: string[] = []
      for (const file of files) {
        try {
          paths.push(await uploadDroppedFile(terminalId, file))
        } catch (error) {
          logger.warn('A dropped file could not be sent', error)
          setFailed(file.name)
        }
        setUploading((count) => count - 1)
      }
      if (paths.length > 0) onSaved(paths)
    },
    [enabled, terminalId, onSaved],
  )

  const handlers = {
    onDragEnter: (event: DragEvent) => {
      if (!enabled || !hasFiles(event)) return
      event.preventDefault()
      depth.current += 1
      setDragging(true)
    },
    onDragOver: (event: DragEvent) => {
      if (!enabled || !hasFiles(event)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    },
    onDragLeave: (event: DragEvent) => {
      if (!enabled || !hasFiles(event)) return
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setDragging(false)
    },
    onDrop: (event: DragEvent) => {
      if (!enabled || !hasFiles(event)) return
      event.preventDefault()
      depth.current = 0
      setDragging(false)
      void give(Array.from(event.dataTransfer.files))
    },
  }

  return {
    dragging,
    uploading,
    failed,
    handlers,
    give: (files) => void give(files),
  }
}
