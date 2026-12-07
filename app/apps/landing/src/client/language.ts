import { LOCALE_CHOICE_KEY } from '../site'

/**
 * The language switch remembers the visitor's choice, which then wins over
 * the browser's languages (src/pages/languageScript.ts).
 */
export function rememberLanguageChoice() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    'a[data-locale]',
  )) {
    link.addEventListener('click', () => {
      try {
        localStorage.setItem(LOCALE_CHOICE_KEY, link.dataset.locale ?? '')
      } catch {
        // Storage blocked: the language script redirects no one then.
      }
    })
  }
}
