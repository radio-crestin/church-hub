/**
 * Why the server stops: the operator closed the app, or anything else, which
 * may be in the middle of a service.
 */
export type ShutdownReason = 'closed' | 'interrupted'

/**
 * The desktop shell starts the sidecar with a pipe on its stdin, which only
 * the shell holds, and sets CHURCH_HUB_EXIT_WITH_PARENT. When the shell ends
 * in any way (quit, SIGTERM, force quit, crash, logout), the OS closes that
 * pipe and stdin reaches its end: the sidecar then shuts down instead of
 * living on and holding its port (T-149).
 *
 * The shell quitting on purpose first writes SIDECAR SHUTDOWN and waits a
 * moment: the sidecar shuts down properly then (a stream ended, not cut), as
 * 'closed'. Coming right back (an update, a restart of the server or of the
 * computer), it writes SIDECAR RESTART instead: 'interrupted', as when the
 * shell is gone without a word.
 *
 * Off unless the shell asks for it: a sidecar started any other way (the
 * smoke test, a terminal) may have a stdin that is closed from the start.
 */
export function exitWithParent(
  shutdown: (reason: ShutdownReason) => Promise<void>,
): void {
  if (process.env.CHURCH_HUB_EXIT_WITH_PARENT !== 'true') return

  let gone = false
  const onParentGone = (reason: ShutdownReason) => {
    if (gone) return
    gone = true
    // biome-ignore lint/suspicious/noConsole: Shutdown reason for the logs
    console.log('[shutdown] The desktop shell quits or is gone: shutting down')
    void shutdown(reason)
  }
  process.stdin.on('end', () => onParentGone('interrupted'))
  process.stdin.on('close', () => onParentGone('interrupted'))
  // Drained, so 'end' can fire; the one line the shell writes is its quit.
  process.stdin.on('data', (chunk) => {
    const line = String(chunk)
    if (line.includes('SIDECAR SHUTDOWN')) onParentGone('closed')
    else if (line.includes('SIDECAR RESTART')) onParentGone('interrupted')
  })
  process.stdin.resume()
}

/**
 * The shell's pid while it asks the sidecar to end with it, else 0. The boot
 * server's worker watches it: the main thread's long synchronous boot work
 * (migrations, seeding, search index) holds back the stdin 'end' event.
 */
export function parentToWatch(): number {
  return process.env.CHURCH_HUB_EXIT_WITH_PARENT === 'true' ? process.ppid : 0
}
