import { STAGE_MICS } from './stageMics'
import type { MicProfile } from './types'

const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** A stage mic by its name, an alias ("sm58", "beta 58") or its slug ("shure-sm58"); undefined when unknown. */
export function findMicProfile(
  name: string | undefined,
): MicProfile | undefined {
  if (!name) return undefined
  const key = name.trim().toLowerCase()
  const id = slug(key)
  return STAGE_MICS.find(
    (mic) =>
      mic.aliases.includes(key) ||
      mic.name.toLowerCase() === key ||
      slug(mic.name) === id ||
      mic.aliases.some((alias) => slug(alias) === id),
  )
}
