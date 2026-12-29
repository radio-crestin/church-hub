import type { WebPage, WebPageConfig } from './types'

/** What a page is called, there and in the list of the pages used before. */
export interface PageNames {
  /** An address one gave it, until it is there. */
  headedFor: string | null
  /** The last address one gave it that it reached, by its name there. */
  given: WebPageConfig
  /** Where that address led: a page followed from there has another name. */
  givenAt: string | null
  /** What a person called the address it was opened with. */
  called: string | null
}

const siteOf = (url: string) => new URL(url).hostname

/** Going by its site's name, nobody called it anything yet. */
const calledBy = ({ url, title }: WebPageConfig) =>
  title === siteOf(url) ? null : title

export const namesOf = (config: WebPageConfig): PageNames => ({
  headedFor: config.url,
  given: config,
  givenAt: null,
  called: calledBy(config),
})

/**
 * What the page there is called: as a person called its address, else by its
 * `own` title. One that says none, not yet or never (a video, a text), goes by
 * the name it had there before, or by its site.
 */
export function titleOf(names: PageNames, at: string, own?: string): string {
  if (names.called && (names.givenAt ?? at) === at) return names.called
  return own ?? (at === names.givenAt ? names.given.title : siteOf(at))
}

/** The page is somewhere now: what it is called there goes with the address one gave it. */
export function followNames(
  names: PageNames,
  { url, title }: WebPage,
  hasLoaded: boolean,
): PageNames {
  if (hasLoaded && names.headedFor) {
    const isFirst = names.givenAt === null
    return {
      headedFor: null,
      given: { url: names.headedFor, title },
      givenAt: url,
      called: isFirst ? names.called : null,
    }
  }
  if (url !== names.givenAt) return names
  return { ...names, given: { ...names.given, title } }
}

/** Its presentation calls the address otherwise now. */
export function callAnew(names: PageNames, config: WebPageConfig): PageNames {
  return { ...names, called: calledBy(config) }
}
