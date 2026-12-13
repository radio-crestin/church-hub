import { onOpenUrl } from '@tauri-apps/plugin-deep-link'

import { addressToOpen } from './addressToOpen'

/** Hands each hub link tapped while the app runs to `open`, as the app's address. */
export function listenForAppLinks(open: (address: string) => void) {
  return onOpenUrl((links) => {
    const link = links[0]
    const address = link && addressToOpen(link)
    if (address) open(address)
  })
}
