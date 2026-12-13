/** Chromium's offer to install the web app (not in TypeScript's DOM types). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let offer: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

/**
 * The browser's install offer this page holds, if any (Chrome, Edge,
 * Android): captureInstallPrompt keeps it, promptInstall spends it.
 */
export const installPromptStore = {
  get: () => offer,
  set(next: BeforeInstallPromptEvent | null) {
    offer = next
    for (const listener of listeners) listener()
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
