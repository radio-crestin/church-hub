import { classCandidates } from './classCandidates'
import { classNames } from './classNames'
import { tailwindCompiler } from './tailwindCompiler'

/** A Tailwind class's selector as it appears in the built CSS (each symbol escaped). */
const selector = (name: string) =>
  `.${name.replace(/[^\w-]/g, (symbol) => `\\${symbol}`)}`

/**
 * The CSS of the Tailwind classes a component uses, and the ones in its
 * className attributes that make nothing (palette colours, typos), for the
 * agent to fix.
 */
export async function tailwindCss(
  source: string,
): Promise<{ css: string; unknownClasses: string[] }> {
  const css = (await tailwindCompiler()).build(classCandidates(source))
  const unknownClasses = classNames(source).filter(
    (name) => !css.includes(selector(name)),
  )
  return { css, unknownClasses }
}
