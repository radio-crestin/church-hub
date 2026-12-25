import type { Page } from '@playwright/test'

/**
 * Fires a configured Next/Prev shortcut (Settings → Shortcuts) the way the app
 * receives one. Those keys are held OS-wide by the desktop shell, so a browser
 * cannot press them; the shortcut manager hands every one it catches to the
 * page as this event, and that hand-off is what runs here.
 */
export async function pressNavigationShortcut(
  page: Page,
  direction: 'next' | 'prev',
  shortcut: string,
): Promise<void> {
  await page.evaluate(
    ([eventDirection, eventShortcut]) => {
      window.dispatchEvent(
        new CustomEvent('navigation-shortcut', {
          detail: { direction: eventDirection, shortcut: eventShortcut },
          cancelable: true,
        }),
      )
    },
    [direction, shortcut] as const,
  )
}

/**
 * Presses a key that arrives both ways, as the page's key and right after as
 * the configured shortcut. The page sends the shortcut itself, from a listener
 * that runs just after the app's own, like one physical press: sent by the
 * test, it can land later than the app allows when the machine is busy.
 */
export async function pressKeyEchoedAsShortcut(
  page: Page,
  key: string,
  direction: 'next' | 'prev',
  shortcut: string,
): Promise<void> {
  await page.evaluate(
    ([eventDirection, eventShortcut]) => {
      const echo = (event: KeyboardEvent) => {
        if (['Control', 'Meta'].includes(event.key)) return
        window.removeEventListener('keydown', echo)
        window.dispatchEvent(
          new CustomEvent('navigation-shortcut', {
            detail: { direction: eventDirection, shortcut: eventShortcut },
            cancelable: true,
          }),
        )
      }
      window.addEventListener('keydown', echo)
    },
    [direction, shortcut] as const,
  )
  await page.keyboard.press(key)
}
