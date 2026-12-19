import type { AddressWrite } from './types'

/** A switch value that means on, however it was given (ON, true, 1). */
export function isOn(value: AddressWrite['value']): boolean {
  return value === 'ON' || value === true || value === 1 || value === '1'
}
