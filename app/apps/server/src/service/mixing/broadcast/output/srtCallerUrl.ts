/** How OBS or the relay reads a feed: an SRT caller to the mix's listener on this computer, 120 ms of latency. */
export function srtCallerUrl(port: number): string {
  return `srt://127.0.0.1:${port}?mode=caller&latency=120000`
}
