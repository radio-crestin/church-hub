const HOSTS = new Set(['github.com', 'raw.githubusercontent.com'])
const REPOSITORY_PATH = '/radio-crestin/Holy-Bible-XML-Format/'

/** Whether `value` is a file of the Holy-Bible-XML-Format repository on GitHub. */
export function isBibleDownloadUrl(value: string): boolean {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return (
    url.protocol === 'https:' &&
    HOSTS.has(url.hostname) &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    url.pathname.startsWith(REPOSITORY_PATH)
  )
}
