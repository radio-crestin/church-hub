import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * Loaded into a spec's server (`bun --preload`, ExtraServer's `preload`),
 * never part of the app: a computer so busy that the server's line of work
 * is twelve seconds long. It gets that long once the file LONG_LINE_FILE is
 * there; between two pieces, the server does what else comes in.
 */
const file = process.env.LONG_LINE_FILE
if (!file) throw new Error('long-line.preload needs LONG_LINE_FILE')

const { nextTurn } = (await import(
  fileURLToPath(
    new URL('../../../server/src/utils/nextTurn.ts', import.meta.url),
  )
)) as { nextTurn: () => Promise<void> }

const PIECES = 600
const PIECE_MS = 20

const timer = setInterval(() => {
  if (!existsSync(file)) return
  clearInterval(timer)
  // biome-ignore lint/suspicious/noConsole: the spec waits for this line
  console.log('[long-line] begins')
  for (let i = 0; i < PIECES; i++) {
    void nextTurn().then(() => {
      const end = performance.now() + PIECE_MS
      while (performance.now() < end) {
        // At work, as a search or an import is.
      }
    })
  }
}, 50)
