import { CanvasAddon } from '@xterm/addon-canvas'
import { WebglAddon } from '@xterm/addon-webgl'
import type { Terminal } from '@xterm/xterm'

import { createLogger } from '~/utils/logger'

const logger = createLogger('mixing:terminals')

export type TerminalRenderer = 'webgl' | 'canvas' | 'dom'

/**
 * The fastest renderer this device has (AI Mixing's loadRenderer): WebGL,
 * else canvas, and canvas again when WebGL loses its context. Touch screens
 * keep xterm's DOM renderer, which selects and scrolls best under a finger.
 */
export function loadRenderer(
  term: Terminal,
  touch: boolean,
  onChange: (renderer: TerminalRenderer) => void,
): TerminalRenderer {
  if (touch) return 'dom'
  const canvas = () => {
    term.loadAddon(new CanvasAddon())
    onChange('canvas')
    return 'canvas' as const
  }
  try {
    const webgl = new WebglAddon()
    webgl.onContextLoss(() => {
      webgl.dispose()
      canvas()
    })
    term.loadAddon(webgl)
    return 'webgl'
  } catch (error) {
    logger.warn('WebGL is unavailable, drawing on a canvas', error)
    return canvas()
  }
}
