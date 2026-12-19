import { getApiUrl } from '~/config'
import { reachedDirectly } from '~/features/background-media/service/reachedDirectly'
import { sendWithProgress } from '~/features/background-media/service/sendWithProgress'
import { apiFetch } from '~/utils/apiFetch'
import { getAuthHeaders } from '~/utils/getAuthHeaders'
import { MixingRequestError } from '../../service/MixingRequestError'
import type { PluginInstall } from '../types'

/** The answer's JSON, or nothing (a bare 413 from the server's body limit). */
function parseJson(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

/**
 * Sends a plug-in file (.vst3, .clap or .zip) to the church PC, which
 * installs it in Church Hub's own plug-in folder and scans for it. Not
 * through `fetcher`: its 15 s timeout would cut a large plug-in short.
 */
export async function uploadPlugin(
  file: File,
  onProgress: (fraction: number) => void,
): Promise<PluginInstall> {
  const url = `${getApiUrl()}/api/mixing/hostfx/plugins/install?name=${encodeURIComponent(file.name)}`
  const headers = {
    ...getAuthHeaders(),
    'Content-Type': 'application/octet-stream',
  }
  const { status, text } = reachedDirectly()
    ? await sendWithProgress(
        url,
        { method: 'POST', headers, body: file, withCredentials: true },
        onProgress,
      )
    : await apiFetch(url, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: file,
      }).then(async (response) => ({
        status: response.status,
        text: await response.text(),
      }))
  const answer = parseJson(text)
  if (status >= 400) {
    throw new MixingRequestError(
      status,
      (answer.error as string | undefined) ?? `HTTP ${status}`,
      answer.data,
      {
        code: answer.code as string | undefined,
        source: answer.source as string | undefined,
      },
    )
  }
  return answer.data as PluginInstall
}
