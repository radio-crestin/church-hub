/**
 * The stream's master playlist: the video, at its peak bandwidth (bits per
 * second), with the subtitles rendition of the text on screen.
 */
export function renderMasterPlaylist(bandwidth: number): string {
  return [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="Church Hub",LANGUAGE="ro",DEFAULT=YES,AUTOSELECT=YES,URI="subtitles/index.m3u8"',
    `#EXT-X-STREAM-INF:BANDWIDTH=${Math.ceil(bandwidth)},SUBTITLES="subs"`,
    'video/index.m3u8',
    '',
  ].join('\n')
}
