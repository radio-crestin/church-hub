import { resolveMediaUrl } from '~/features/background-media/utils/resolveMediaUrl'
import { apiFetch } from '~/utils/apiFetch'
import { getAuthHeaders } from '~/utils/getAuthHeaders'

/** Not on the hub yet, no internet to reach it, or anything else. */
export type VideoProblem = 'notThere' | 'offline' | 'failed'

const PROBLEMS: Record<number, VideoProblem> = {
  404: 'notThere',
  504: 'offline',
}

/**
 * Why a "What's new" video can't be had, asked of the server, since an
 * `<img>` or a `<video>` only says that it failed. Null when it is there.
 */
export async function findVideoProblem(
  url: string,
): Promise<VideoProblem | null> {
  try {
    const { ok, status } = await apiFetch(resolveMediaUrl(url), {
      method: 'HEAD',
      credentials: 'include',
      headers: getAuthHeaders(),
    })
    return ok ? null : (PROBLEMS[status] ?? 'failed')
  } catch {
    // The church PC itself didn't answer, whatever the internet does.
    return 'failed'
  }
}
