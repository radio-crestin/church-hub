import type { ExportSongsNews, ExportSongsTask } from './types'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'

const text = new TextEncoder()

/**
 * Songs with their slides, for an export, as the JSON the page reads
 * (`{ data: SongWithSlides[] }`): a helper reads them, and what it hands over
 * is passed on as it is, never put together here.
 */
export async function exportSongs(
  task: ExportSongsTask,
): Promise<ReadableStream<Uint8Array>> {
  let parts: Uint8Array[] = []
  await runHeavyJob('songs-export', task, {
    onTell: (message) => {
      const news = message as ExportSongsNews
      if (news.type === 'start') parts = []
      // Without the list's own brackets: the pages make one list.
      else
        parts.push(
          ...(parts.length > 0 ? [text.encode(',')] : []),
          news.json.subarray(1, -1),
        )
    },
  })
  const body = [text.encode('{"data":['), ...parts, text.encode(']}')]
  return new ReadableStream({
    pull(controller) {
      const part = body.shift()
      if (part) controller.enqueue(part)
      else controller.close()
    },
  })
}
