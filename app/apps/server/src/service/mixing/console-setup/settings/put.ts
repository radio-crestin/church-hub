/** Adds one setting: a strip-relative address without its leading slash ("ch/01/eq/on") and its value. */
export type Put = (address: string, value: string | number) => void

export const onOff = (on: boolean) => (on ? 'ON' : 'OFF')

/** A group bitmap: bit n-1 for group n. */
export const bits = (numbers: number[]) =>
  numbers.reduce((mask, n) => mask | (1 << (n - 1)), 0)
