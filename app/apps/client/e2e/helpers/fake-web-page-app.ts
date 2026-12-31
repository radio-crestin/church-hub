import { expect } from '@playwright/test'

import type {
  ShellCommand,
  ShellReport,
} from '../../../server/src/service/web-pages/shellMessages'
import type { WebPageInput } from '../../../server/src/service/web-pages/types'

/** What the test servers and their stand-in desktop app link with. */
export const SHELL_TOKEN = 'e2e-shell-token'

/**
 * Stands in for the desktop app, which holds the web pages in web views of its
 * own (app/tauri/src/web_page): keeps what the server asks of it, and says of
 * each page what the test wants. By default every page loads at once.
 */
export class FakeWebPageApp {
  readonly commands: ShellCommand[] = []
  /** What a page is called once it loaded. */
  title = 'Summer camp'
  loadsAtOnce = true
  /**
   * Every page's picture, a JPEG, sent from its opening on when there is one
   * then; null meanwhile sends none.
   */
  picture: Buffer | null = null
  /** What to do with what is done in a page, for a page that answers it. */
  onInput?: (input: WebPageInput) => void
  private socket: WebSocket | null = null
  private baseURL = ''

  async link(baseURL: string, token = SHELL_TOKEN) {
    this.baseURL = baseURL
    const socket = this.connect(`/api/web-pages/shell?token=${token}`)
    this.socket = socket
    socket.onmessage = ({ data }) => {
      const command = JSON.parse(String(data)) as ShellCommand
      this.commands.push(command)
      if (command.type === 'input') this.onInput?.(command.input)
      if (command.type !== 'open') return
      if (this.loadsAtOnce) this.load(command.page)
      if (this.picture) this.sendPicture(command.page, command.token)
    }
    await new Promise((resolve, reject) => {
      socket.onopen = resolve
      socket.onerror = () => reject(new Error('the desktop app was refused'))
    })
  }

  private connect(path: string) {
    const url = new URL(path, this.baseURL)
    url.protocol = 'ws:'
    return new WebSocket(url)
  }

  /** As the app on Linux: JPEG pictures alone, five a second (stream/messages.rs). */
  private sendPicture(page: string, token: string) {
    const socket = this.connect(
      `/api/web-pages/${encodeURIComponent(page)}/ingest?token=${token}&video=0`,
    )
    const JPEG = 3
    let timer: ReturnType<typeof setInterval>
    socket.onopen = () => {
      timer = setInterval(() => {
        if (this.picture) {
          socket.send(new Uint8Array([JPEG, ...this.picture]))
        }
      }, 200)
    }
    socket.onclose = () => clearInterval(timer)
  }

  /** What was done in a page, in order; how the pointer got there left out. */
  inputsOf(page: string) {
    return this.of(page).flatMap((command) =>
      command.type === 'input' && command.input.kind !== 'move'
        ? [command.input]
        : [],
    )
  }

  report(report: ShellReport) {
    this.socket?.send(JSON.stringify(report))
  }

  load(page: string) {
    this.report({ page, title: this.title, canGoBack: false, loaded: true })
  }

  unlink() {
    this.socket?.close()
    this.socket = null
  }

  /** What was asked of one page, in order. */
  of(page: string) {
    return this.commands.filter((command) => command.page === page)
  }

  /** Whether a page may be heard now, as the server said last. */
  isHeard(page: string) {
    const last = this.of(page).findLast(({ type }) => type === 'sound')
    return last?.type === 'sound' && last.on
  }

  /** How loud it plays, percent, as the server said last; null: it never did. */
  volumeOf(page: string) {
    const last = this.of(page).findLast(({ type }) => type === 'volume')
    return last?.type === 'volume' ? last.percent : null
  }

  async waitFor(page: string, command: Record<string, unknown>) {
    await expect
      .poll(() => this.of(page))
      .toContainEqual(expect.objectContaining(command))
  }
}
