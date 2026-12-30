import { invoke } from '@tauri-apps/api/core'

/** The part of this window's page the web page takes, in CSS pixels. */
function areaOf(element: HTMLElement) {
  const { left, top, width, height } = element.getBoundingClientRect()
  return {
    x: left,
    y: top,
    width,
    height,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
  }
}

/**
 * Brings the web page over `element`, in the desktop app's projector window
 * that holds it. False: another window holds it.
 */
export function showWebPageSurface(
  page: string,
  element: HTMLElement,
): Promise<boolean> {
  return invoke<boolean>('web_page_show', { page, area: areaOf(element) })
}

/** Puts it back under this window's page. */
export function hideWebPageSurface(page: string): Promise<void> {
  return invoke('web_page_hide', { page })
}
