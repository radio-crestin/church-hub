import { createLogger } from '~/utils/logger'
import { appAddressOfHubLink } from './appAddressOfHubLink'

const logger = createLogger('app-links')

/** The last link this run of the app opened (sessionStorage: one run). */
export const OPENED_LINK_KEY = 'church-hub-app-link-opened'

/**
 * The app's address of a hub link it is asked to open, noted as opened:
 * the phone keeps answering with the launch link until another one
 * comes, and the app starts over (a reload) on its own page anyway.
 */
export function addressToOpen(link: string): string | null {
  sessionStorage.setItem(OPENED_LINK_KEY, link)
  const address = appAddressOfHubLink(link)
  if (!address) logger.info(`Not a page of the app: ${link}`)
  return address
}
