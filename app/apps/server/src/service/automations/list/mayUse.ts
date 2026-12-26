import type { AutomationProvider } from './types'
import type { Access } from '../access'

export const maySee = (
  { view, onlyHere }: AutomationProvider,
  { may, here }: Access,
) => (here || !onlyHere) && view.some(may)

/** Changing one from the page needs exactly what changing it where it is kept does. */
export const mayChange = (provider: AutomationProvider, access: Access) =>
  maySee(provider, access) && access.may(provider.change)
