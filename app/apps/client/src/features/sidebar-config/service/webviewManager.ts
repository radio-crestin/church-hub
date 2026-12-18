import { isTauri } from '~/features/presentation/utils/openDisplayWindow'
import { createLogger } from '~/utils/logger'
import { isUnreadCountingPage } from './unreadCountingPages'
import { followPageArea } from '../utils/followPageArea'
import { measurePageArea } from '../utils/measurePageArea'
import { pageIdFromWebviewLabel } from '../utils/pageIdFromWebviewLabel'
import { transformToEmbedUrl } from '../utils/transformEmbedUrl'

const logger = createLogger('app:custom-page-webview')

/**
 * Custom pages shown inside the app: each is a child webview of the main
 * window, placed by the desktop shell over the page area (right of the
 * sidebar, below the title bar) and kept there while the area changes.
 * A hidden page keeps running (throttled), so switching back to it is
 * instant: the MAX_HIDDEN_PAGES shown last, and every page counting unread
 * messages in its title (its sidebar badge needs it running).
 */

/**
 * Past this many hidden pages, the one unseen longest is closed: each is a
 * browser page of its own, often 100 MB or more. Shown again, it loads
 * afresh (its logins kept: the webviews share their storage).
 */
const MAX_HIDDEN_PAGES = 3

/** Labels of the child webviews open now, the one shown last at the end. */
const createdWebviews = new Set<string>()

let currentVisibleWebview: string | null = null
let stopFollowingPageArea: (() => void) | null = null

function getWebviewLabel(pageId: string): string {
  return `custom-page-${pageId}`
}

async function invokeShell(command: string, args: Record<string, unknown>) {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke(command, args)
}

/** Keeps the visible webview over the page area until it is hidden. */
function followWithVisibleWebview(label: string): void {
  stopFollowingPageArea?.()
  stopFollowingPageArea = followPageArea(() => {
    if (currentVisibleWebview !== label) return
    invokeShell('update_child_webview', {
      label,
      area: measurePageArea(),
    }).catch((error: unknown) => {
      logger.error(`Failed to place ${label}:`, error)
    })
  })
}

function stopFollowing(): void {
  stopFollowingPageArea?.()
  stopFollowingPageArea = null
}

/**
 * Creates or shows the child webview of a custom page over the page area.
 * Shown through the app's own commands: the capabilities refuse the JS
 * webview.show().
 */
export async function showCustomPageWebview(
  pageId: string,
  url: string,
): Promise<void> {
  if (!isTauri()) return

  const label = getWebviewLabel(pageId)

  if (currentVisibleWebview && currentVisibleWebview !== label) {
    await hideWebviewByLabel(currentVisibleWebview)
  }

  const { Webview } = await import('@tauri-apps/api/webview')
  const area = measurePageArea()

  if (await Webview.getByLabel(label)) {
    await invokeShell('show_child_webview', { label, area })
  } else {
    await invokeShell('create_child_webview', {
      label,
      url: transformToEmbedUrl(url),
      area,
    })
  }

  createdWebviews.delete(label)
  createdWebviews.add(label)
  currentVisibleWebview = label
  followWithVisibleWebview(label)
  await closeHiddenPagesOverLimit()
}

/** Closes the hidden pages unseen longest, past MAX_HIDDEN_PAGES. */
async function closeHiddenPagesOverLimit(): Promise<void> {
  const hidden = [...createdWebviews].filter(
    (label) => label !== currentVisibleWebview,
  )
  let over = hidden.length - MAX_HIDDEN_PAGES
  for (const label of hidden) {
    if (over <= 0) return
    if (isUnreadCountingPage(pageIdFromWebviewLabel(label) ?? '')) continue
    over--
    createdWebviews.delete(label)
    await invokeShell('close_child_webview', { label }).catch(
      (error: unknown) => logger.error(`Failed to close ${label}:`, error),
    )
  }
}

/**
 * Hides a webview by its label; it keeps running in the background. Moved
 * off-screen first, so it never overlaps a page shown after it.
 */
async function hideWebviewByLabel(label: string): Promise<void> {
  if (currentVisibleWebview === label) {
    currentVisibleWebview = null
    stopFollowing()
  }

  try {
    const { Webview } = await import('@tauri-apps/api/webview')
    const { LogicalPosition } = await import('@tauri-apps/api/dpi')

    const webview = await Webview.getByLabel(label)
    if (!webview) return

    await webview.setPosition(new LogicalPosition(-9999, -9999))
    await invokeShell('hide_child_webview', { label })
  } catch (error) {
    logger.error(`Failed to hide ${label}:`, error)
  }
}

/** Hides the custom page shown now, when the app leaves it. */
export async function hideCurrentWebview(): Promise<void> {
  if (!isTauri() || !currentVisibleWebview) return
  await hideWebviewByLabel(currentVisibleWebview)
}

/** Hides every custom page, when the app goes to a page of its own. */
export async function hideAllCustomPageWebviews(): Promise<void> {
  if (!isTauri()) return
  for (const label of createdWebviews) {
    await hideWebviewByLabel(label)
  }
}
