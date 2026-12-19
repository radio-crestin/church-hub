import type { ChainEffect } from '../types'

/** A chain as the change log keeps it: its effects, parameters, bypass and plug-in state, as JSON. */
export const chainValue = (chain: ChainEffect[]): string =>
  JSON.stringify(chain)

/** A logged chain back as effects. */
export const parseChainValue = (value: string): ChainEffect[] =>
  JSON.parse(value) as ChainEffect[]

/** The same chain but for a plug-in's state, which the plug-in rewrites by itself as it runs. */
export function sameChain(a: string, b: string): boolean {
  const strip = (value: string) =>
    JSON.stringify(parseChainValue(value).map(({ state: _, ...e }) => e))
  return strip(a) === strip(b)
}
