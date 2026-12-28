import { useMutation } from '@tanstack/react-query'

import { isMobile } from '~/config'
import { isTauri } from '~/utils/isTauri'
import { callMixingTool } from '../../agents/service/callMixingTool'

interface RecordingFolder {
  folder: string
  /** One of the recording's files in it, when there is one. */
  file: string | null
}

const show = (recordingId: string, open = true) =>
  callMixingTool<RecordingFolder>('recording_reveal', { recordingId, open })

/**
 * Shows the folder with a recording's sound on the computer running Church
 * Hub. The server opens it, but in the desktop app on Windows the app does:
 * Windows puts a window in front only for the program the person is using,
 * so the server's could open behind the app.
 */
export function useShowRecordingFolder() {
  return useMutation({
    mutationFn: async (recordingId: string) => {
      const appOpens =
        isTauri() && !isMobile() && navigator.userAgent.includes('Windows')
      const { folder, file } = await show(recordingId, !appOpens)
      if (!appOpens) return
      const { revealItemInDir } = await import('@tauri-apps/plugin-opener')
      await revealItemInDir(file ?? folder).catch(() => show(recordingId))
    },
  })
}
