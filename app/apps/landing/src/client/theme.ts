/** Keeps the page in the system's theme when it changes while open. */
export function followSystemTheme() {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  dark.addEventListener('change', (event) => {
    document.documentElement.classList.toggle('dark', event.matches)
  })
}
