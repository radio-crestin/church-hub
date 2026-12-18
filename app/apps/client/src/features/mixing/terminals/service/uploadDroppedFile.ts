import { fetchJsonWithStatus } from '~/utils/fetcher'
import { MixingRequestError } from '../../service/MixingRequestError'

/** A big file over the remote tunnel takes a while: a minute per drop is plenty. */
const UPLOAD_TIMEOUT_MS = 60_000

/**
 * Sends a file dropped or pasted on a terminal to its session's folder
 * (POST /api/mixing/terminals/{id}/files) and returns where it was saved.
 */
export async function uploadDroppedFile(
  id: string,
  file: File,
): Promise<string> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: { path: string }
    error?: string
  }>(
    `/api/mixing/terminals/${id}/files?name=${encodeURIComponent(file.name)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
      timeout: UPLOAD_TIMEOUT_MS,
    },
  )
  if (status >= 400 || !body.data) {
    throw new MixingRequestError(status, body.error ?? `HTTP ${status}`)
  }
  return body.data.path
}
