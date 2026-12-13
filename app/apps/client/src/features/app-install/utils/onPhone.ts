import { storeOfDevice } from '~/features/app-banner/storeOfDevice'

/** A phone or tablet: it installs apps from a store, so no desktop installer fits it. */
export function onPhone(): boolean {
  const device = {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    insideApp: false,
  }
  return storeOfDevice(device) !== null
}
