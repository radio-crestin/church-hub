import type { ILinkProvider, Terminal } from '@xterm/xterm'

import { findPaths } from './findPaths'

/** Paths in the terminal's text become links that `open` on this computer (AI Mixing's open_path). */
export function pathLinks(
  term: Terminal,
  open: (path: string) => void,
): ILinkProvider {
  return {
    provideLinks(y, callback) {
      const line = term.buffer.active.getLine(y - 1)?.translateToString(true)
      if (!line) return callback(undefined)
      const links = findPaths(line).map(({ path, start }) => ({
        text: path,
        range: {
          start: { x: start + 1, y },
          end: { x: start + path.length, y },
        },
        activate: () => open(path),
      }))
      callback(links.length > 0 ? links : undefined)
    },
  }
}
