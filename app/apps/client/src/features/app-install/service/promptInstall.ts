import { createLogger } from '~/utils/logger'
import { installPromptStore } from './installPromptStore'

const logger = createLogger('app-install')

/**
 * Shows the browser's install prompt. An offer prompts once: it is spent
 * whatever the answer (the browser offers again later if declined).
 */
export async function promptInstall(): Promise<void> {
  const offer = installPromptStore.get()
  if (!offer) return
  installPromptStore.set(null)
  await offer.prompt()
  const { outcome } = await offer.userChoice
  logger.info(`Web app install: ${outcome}`)
}
