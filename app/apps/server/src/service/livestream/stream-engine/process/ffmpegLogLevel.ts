export type LoggerLevel = 'error' | 'warning' | 'verbose' | 'trace'

/**
 * The logger level for a line FFmpeg printed with `-loglevel level+…`
 * (`[rtmp @ 0x…] [warning] …`): its errors and warnings as ours, its
 * information as verbose, its chatter as trace.
 */
export function ffmpegLogLevel(line: string): LoggerLevel {
  const level = line.match(
    /\[(panic|fatal|error|warning|info|verbose|debug|trace)\]/,
  )?.[1]
  if (level === 'panic' || level === 'fatal' || level === 'error')
    return 'error'
  if (level === 'warning') return 'warning'
  if (level === 'info') return 'verbose'
  return 'trace'
}
