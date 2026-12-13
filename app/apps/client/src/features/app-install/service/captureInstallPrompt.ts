import {
  type BeforeInstallPromptEvent,
  installPromptStore,
} from './installPromptStore'

/**
 * Keeps the browser's offer to install the web app for the Install dialog,
 * from the page's start: it comes once, often before the app has drawn.
 * Once installed, the offer is gone.
 */
export function captureInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // The dialog asks instead of the browser's own bar.
    event.preventDefault()
    installPromptStore.set(event as BeforeInstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => installPromptStore.set(null))
}
