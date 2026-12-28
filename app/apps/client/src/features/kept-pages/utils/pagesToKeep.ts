import { isTouchScreen } from '~/utils/isTouchScreen'

const FEW_PAGES = 4
const WEAK_CORES = 4
const WEAK_MEMORY_GB = 4

/**
 * How many pages stay ready: all of them on a computer, a few on a phone, a
 * tablet or a weak computer, where memory is short. Safari doesn't tell the
 * memory: there the cores alone decide.
 */
export function pagesToKeep(): number {
  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & {
    deviceMemory?: number
  }
  const isWeak =
    hardwareConcurrency <= WEAK_CORES ||
    (deviceMemory !== undefined && deviceMemory <= WEAK_MEMORY_GB)
  return isWeak || isTouchScreen() ? FEW_PAGES : Number.POSITIVE_INFINITY
}
