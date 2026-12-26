import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { importStatus } from '../../recordings/aiMixing/importStatus'
import { diskSpace } from '../../recordings/diskSpace'
import { listRecordings } from '../../recordings/listRecordings'
import { getPlayback } from '../../recordings/playback/currentPlayback'
import { recordedMs } from '../../recordings/recordedMs'
import { listPendingRestores } from '../../routing/listPendingRestores'

export const recordingListTool = defineTool({
  name: 'recording_list',
  description:
    'List multitrack recordings (newest first): date, console, length, sample rate, tracks (each with what it recorded: input "In 14" (X Air: the socket) and channels [11] (the channels that took it then), named after those channels), notes (each about one track or all, at a moment or the whole take, by a person, an agent or a pause; one with `marker` is a marker the person put in Changes while it recorded: its name, and what they wrote in text), droppedFrames (audio frames lost because the computer fell behind: 0 when nothing was lost). Also what plays through the console now, the import from AI Mixing under way (aiMixingImport: how far, and why it waits), routing waiting to be restored, and the free disk space (with how long it lasts while recording).',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => {
    const recordings = listRecordings().map((r) => ({
      ...r,
      durationMs: Math.round(recordedMs(r)),
    }))
    const running = recordings.find((r) => r.status === 'recording')
    const playing = getPlayback()
    return {
      recordings,
      playing: playing && playing.status !== 'stopped' ? playing : null,
      aiMixingImport: importStatus.get(),
      pendingRestores: listPendingRestores(),
      disk: diskSpace(
        running ? running.sampleRate * 3 * running.tracks.length : undefined,
      ),
    }
  },
})
