import type { AnyRouter } from '@tanstack/react-router'

import { yieldToIdle } from '~/utils/async-utils'
import { createLogger } from '~/utils/logger'
import { keepLoadedAppFiles } from './keepLoadedAppFiles'
import { markStep } from '../utils/markStep'
import { whenControlled } from '../utils/whenControlled'

const logger = createLogger('public-app')

/**
 * Loads the code of every page, one at a time while the app is idle, through
 * the service worker, which keeps it (runtimeCaching): a device connected to
 * its church computer once opens any page there the day the church has no
 * internet, a song it never opened before too.
 */
export async function keepEveryPage(router: AnyRouter): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  await whenControlled()
  for (const route of Object.values(router.routesById)) {
    await yieldToIdle(1000)
    try {
      await router.loadRouteChunk(route)
    } catch (error) {
      logger.warn(`Could not keep the page ${route.id} offline`, error)
    }
  }
  // A page's code still on its way when the worker took over went past it.
  await keepLoadedAppFiles()
  markStep('pages-kept')
}
