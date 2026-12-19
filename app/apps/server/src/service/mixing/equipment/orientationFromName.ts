import { ORIENTATION } from './calibrationPatterns'

/** 0 or 90 when a file name says so ("_90deg", "0°", "90 degree"), else undefined. */
export function orientationFromName(name: string): 0 | 90 | undefined {
  const match = ORIENTATION.exec(name)
  if (!match) return undefined
  return match[1] === '90' ? 90 : 0
}
