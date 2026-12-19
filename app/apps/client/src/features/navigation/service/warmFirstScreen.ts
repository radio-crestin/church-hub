import { withinFirstScreenWait } from './withinFirstScreenWait'

/**
 * A route loader's warm-up: the loads of what the page shows first, waited
 * for until they are in or until the first-screen wait is over. They keep
 * loading past it; a failed one is the page's to show (cacheQuery logs it).
 */
export async function warmFirstScreen(
  loads: Promise<unknown>[],
): Promise<void> {
  await withinFirstScreenWait(Promise.allSettled(loads))
}
