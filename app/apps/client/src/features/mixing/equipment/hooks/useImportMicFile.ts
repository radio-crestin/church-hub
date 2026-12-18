import { useMutation, useQueryClient } from '@tanstack/react-query'

import { fetchJsonWithStatus } from '~/utils/fetcher'
import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'
import { MixingRequestError } from '../../service/MixingRequestError'

/** What is imported: a measurement mic's calibration or a mic's response curve. */
export type ImportKind = 'calibration' | 'response'

/** Where the file comes from: picked in the browser, pasted, or an https link. */
export type ImportSource = { file: File } | { text: string } | { url: string }

/** The server fetches a link (up to 60 s) before it reads it. */
const LINK_TIMEOUT_MS = 75_000

const TOOL: Record<ImportKind, string> = {
  calibration: 'equipment_import_calibration',
  response: 'equipment_import_mic_response',
}

/** A picked file goes up as the raw body to the upload route, as the tools read it. */
async function upload(micId: string, kind: ImportKind, file: File) {
  const { status, body } = await fetchJsonWithStatus<{ error?: string }>(
    `/api/mixing/equipment/${encodeURIComponent(micId)}/${kind}?name=${encodeURIComponent(file.name)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: await file.arrayBuffer(),
      timeout: 60_000,
    },
  )
  if (status >= 400)
    throw new MixingRequestError(status, body.error ?? `HTTP ${status}`)
}

/** Imports a calibration or a response curve into a mic's profile; the equipment is read again after. */
export function useImportMicFile(micId: string, kind: ImportKind) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (source: ImportSource) => {
      if ('file' in source) return upload(micId, kind, source.file)
      await callMixingTool(
        TOOL[kind],
        'text' in source
          ? { micId, text: source.text, fileName: 'pasted.txt' }
          : { micId, source: source.url },
        LINK_TIMEOUT_MS,
      )
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentQueryKey('equipment') }),
  })
}
