interface StreamUrls {
  hlsUrl: string | null
  posterUrl: string | null
}

const folderOf = (url: string) => url.slice(0, url.lastIndexOf('/') + 1)

/** A stream (a session, a video) with its HLS URL now `hlsUrl`, and its picture next to it. */
export function atHlsUrl<T extends StreamUrls>(stream: T, hlsUrl: string): T {
  if (!stream.hlsUrl) return stream
  const was = folderOf(stream.hlsUrl)
  const posterUrl = stream.posterUrl?.startsWith(was)
    ? folderOf(hlsUrl) + stream.posterUrl.slice(was.length)
    : stream.posterUrl
  return { ...stream, hlsUrl, posterUrl }
}
