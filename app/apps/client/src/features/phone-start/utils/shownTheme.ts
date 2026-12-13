/** The theme this page shows now (index.html puts its class on the root). */
export function shownTheme(): 'light' | 'dark' {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark'
}
