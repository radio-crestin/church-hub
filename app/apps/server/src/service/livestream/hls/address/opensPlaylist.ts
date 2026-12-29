const TIMEOUT_MS = 10_000

/** Whether anyone can open the HLS playlist at `url`, and it is one. */
export async function opensPlaylist(url: string): Promise<boolean> {
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    return answer.ok && (await answer.text()).startsWith('#EXTM3U')
  } catch {
    return false
  }
}
