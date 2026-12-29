import type { ServerWebSocket } from 'bun'

import type { ShellCommand, ShellReport } from './shellMessages'
import { createLogger } from '../../utils/logger'
import type { WebSocketData } from '../../websocket'

/**
 * The link to the desktop app (app/tauri/src/web_page/link.rs), which holds the
 * web pages in web views of its own: this server says what to open and what
 * someone did on the preview, the app says how each page is doing. The app
 * alone knows the token: it made it, and hands it over as it starts the server.
 */

const logger = createLogger('web-pages')

type Socket = ServerWebSocket<WebSocketData>

interface ShellListener {
  onLinked: () => void
  onReport: (report: ShellReport) => void
  /** The app went away, and its pages with it. */
  onGone: () => void
}

/** Taken out of the environment, which the programs started here inherit. */
const token = process.env.CHURCH_HUB_SHELL_TOKEN || null
delete process.env.CHURCH_HUB_SHELL_TOKEN

let shell: Socket | null = null
let listener: ShellListener | null = null

export function followShell(next: ShellListener) {
  listener = next
}

export const isShellToken = (given: string | null) =>
  token !== null && given === token

/** Whether the desktop app is there to show web pages. */
export const isShellLinked = () => shell !== null

export function toShell(command: ShellCommand): boolean {
  if (!shell) return false
  shell.send(JSON.stringify(command))
  return true
}

export function openShellSocket(socket: Socket) {
  shell?.close(1000, 'replaced')
  shell = socket
  logger.info('The desktop app can show web pages')
  listener?.onLinked()
}

export function closeShellSocket(socket: Socket) {
  if (shell !== socket) return
  shell = null
  logger.info('The desktop app is gone, and its web pages with it')
  listener?.onGone()
}

export function shellMessage(socket: Socket, message: string | Buffer) {
  if (shell !== socket || typeof message !== 'string') return
  listener?.onReport(JSON.parse(message) as ShellReport)
}
