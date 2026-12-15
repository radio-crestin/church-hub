import i18n from 'i18next'

/** When a proposal came, as the clock shows it ("10:42"). */
export function proposalTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
  })
}
