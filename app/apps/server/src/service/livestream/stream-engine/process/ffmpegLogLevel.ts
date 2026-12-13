export type LoggerLevel = 'error' | 'warning' | 'verbose' | 'trace'

/**
 * The logger level for a line FFmpeg printed with `-loglevel level+…`
 * (`[rtmp @ 0x…] [warning] …`): its errors and warnings as ours, its
 * information as verbose, its chatter as trace.
 */
export function ffmpegLogLevel(line: string): LoggerLevel {
  // libsrt's own lines (`12:00:00.000000/*E:SRT.cn: …`): its errors (a
  // caller refused for a wrong passphrase) as warnings, the rest verbose.
  const srt = line.match(/^[\d:.]+\/([*!])\w:SRT/)?.[1]
  if (srt) return srt === '*' ? 'warning' : 'verbose'
  const level = line.match(
    /\[(panic|fatal|error|warning|info|verbose|debug|trace)\]/,
  )?.[1]
  if (level === 'panic' || level === 'fatal' || level === 'error')
    return 'error'
  if (level === 'warning') return 'warning'
  if (level === 'info') return 'verbose'
  return 'trace'
}
