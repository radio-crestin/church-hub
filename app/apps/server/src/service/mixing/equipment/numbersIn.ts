import { NUMBER } from './calibrationPatterns'

/** Every number in a line, in order. */
export function numbersIn(line: string): number[] {
  return [...line.matchAll(NUMBER)].map((m) => Number(m[0]))
}
