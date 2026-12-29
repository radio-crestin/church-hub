import { readVirtualMixers } from './store/readVirtualMixers'

/** Whether this is the id of a virtual mixer there is, not of a console. */
export const isVirtualMixer = (id: string): boolean =>
  readVirtualMixers().mixers.some((mixer) => mixer.id === id)
