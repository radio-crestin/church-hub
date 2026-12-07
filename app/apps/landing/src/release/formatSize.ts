/** "59 MB": an installer's size, in the page's language (decimal megabytes, as macOS and Windows show). */
export function formatSize(bytes: number, lang: string) {
  return new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 0,
  }).format(bytes / 1_000_000)
}
