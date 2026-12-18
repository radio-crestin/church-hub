import type { IDisposable, Terminal } from '@xterm/xterm'

import { createLogger } from '~/utils/logger'

const logger = createLogger('mixing:terminals')

/** Base64 of UTF-8 text, as OSC 52 carries it; null when it isn't. */
function decodeBase64(data: string): string | null {
  try {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/**
 * OSC 52 (`ESC ] 52 ; c ; <base64> BEL`): what a program copies reaches this
 * screen's clipboard. Write only: a read (`?`) is ignored and never answered,
 * so nothing a terminal prints (an agent, a `cat` of a file, the scrollback
 * replayed on re-attach) can type the viewer's clipboard into the shell.
 */
export function oscClipboard(term: Terminal): IDisposable {
  return term.parser.registerOscHandler(52, (data) => {
    const [selection, payload] = data.split(';')
    if (payload === undefined || payload === '?') return true
    if (selection !== 'c' && selection !== '') return true
    const text = decodeBase64(payload)
    if (text !== null) {
      // The page may not hold the focus or the clipboard permission.
      void navigator.clipboard
        ?.writeText(text)
        .catch((error) => logger.warn('A copy to the clipboard failed', error))
    }
    return true
  })
}
