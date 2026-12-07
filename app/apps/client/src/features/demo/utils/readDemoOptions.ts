export interface DemoOptions {
  language: 'ro' | 'en' | 'system'
  theme: 'light' | 'dark' | 'system'
}

/** `/demo?lang=ro|en&theme=light|dark`; the visitor's system otherwise. */
export function readDemoOptions(search = window.location.search): DemoOptions {
  const params = new URLSearchParams(search)
  const lang = params.get('lang')
  const theme = params.get('theme')
  return {
    language: lang === 'ro' || lang === 'en' ? lang : 'system',
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
  }
}
