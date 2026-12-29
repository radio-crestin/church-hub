import { createLogger } from '../../utils/logger'

const logger = createLogger('web-pages')

const ANSWER_WITHIN_MS = 12_000
/** The e2e servers reach no network: there a `dead.` site is down, a `slow.` one takes its time. */
const IS_TEST = process.env.CHURCH_HUB_TEST_WEB_PAGES === 'true'

/**
 * Whether the site answers at all, whatever it answers: the web views of the
 * three systems tell a dead address apart in three ways, or not at all.
 */
export async function canReachSite(url: string): Promise<boolean> {
  if (IS_TEST) {
    const { hostname } = new URL(url)
    if (hostname.startsWith('slow.')) await Bun.sleep(1000)
    return !hostname.startsWith('dead.')
  }
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    })
    await response.body?.cancel()
    return true
  } catch (error) {
    logger.info(`The site does not answer: ${error}`)
    return false
  }
}
