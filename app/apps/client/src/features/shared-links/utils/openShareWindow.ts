import {
  getFrontendUrl,
  isTauri,
} from '~/features/presentation/utils/openDisplayWindow'
import { bringWindowForward } from '~/utils/bringWindowForward'
import { createLogger } from '~/utils/logger'
import type { ShareStart } from '../types'

const logger = createLogger('shared-links')

/** One share window: a second "pop out" brings it forward. */
const WINDOW_NAME = 'share'
/** Tauri's `page-*` windows may load the app's routes (capabilities). */
const TAURI_LABEL = `page-${WINDOW_NAME}`
/** Logical pixels: the share dialog's width, and room for the screens. */
const SIZE = { width: 480, height: 820 }

function shareUrl(start: ShareStart) {
  const search = new URLSearchParams({ standalone: 'true' })
  if (start.kind) search.set('kind', start.kind)
  if (start.screenId !== undefined) search.set('screen', String(start.screenId))
  if (start.account) search.set('account', start.account)
  return `${getFrontendUrl()}/share-screen?${search}`
}

/**
 * Opens the share dialog in a window of its own, where it was, to move to
 * another monitor: a native window in the desktop app, a popup in a browser.
 */
export async function openShareWindow(start: ShareStart, title: string) {
  const url = shareUrl(start)
  if (!isTauri()) {
    window.open(
      url,
      WINDOW_NAME,
      `popup,width=${SIZE.width},height=${SIZE.height}`,
    )
    return
  }
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
  const open = await WebviewWindow.getByLabel(TAURI_LABEL)
  if (open) {
    await bringWindowForward(open)
    return
  }
  const created = new WebviewWindow(TAURI_LABEL, {
    url,
    title,
    ...SIZE,
    center: true,
    resizable: true,
    focus: true,
  })
  created.once('tauri://error', (error) =>
    logger.error('Share window not opened', error),
  )
}
