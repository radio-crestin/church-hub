import type { ConsoleAddress } from '../types'

export const sameAddress = (a: ConsoleAddress, b: ConsoleAddress) =>
  a.kind === b.kind && a.host === b.host && a.port === b.port
