import {
  getFrontendUrl,
  isTauri,
} from '~/features/presentation/utils/openDisplayWindow'
import { createLogger } from '~/utils/logger'

const logger = createLogger('shared-screens')

/** One share window: a second "pop out" brings it forward. */
const WINDOW_NAME = 'share-screen'
/** Tauri's `page-*` windows may load the app's routes (capabilities). */
const TAURI_LABEL = `page-${WINDOW_NAME}`
/** Logical pixels: the share panel's width, and room for its links. */
const SIZE = { width: 480, height: 820 }

/**
 * Opens the share panel of a screen in a window of its own, to move to
 * another monitor: a native window in the desktop app, a popup in a browser.
 */
export async function openShareWindow(screenId: number, title: string) {
  const url = `${getFrontendUrl()}/share-screen/${screenId}?standalone=true`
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
    await open.unminimize()
    await open.setFocus()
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
