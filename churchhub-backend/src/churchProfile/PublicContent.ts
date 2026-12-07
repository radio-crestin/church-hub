/** One of the church's shared song libraries, shown on its public page. */
export interface PublicSource {
  /** The share's folder under `libraries/` (it must be the church's). */
  sourceId: string
  name: string
}

/** One item of a program, as a visitor sees it. */
export interface PublicProgramItem {
  title: string
}

/** A program (a service's order) the church made public. */
export interface PublicProgram {
  title: string
  /** ISO date (YYYY-MM-DD) it is for, when it has one. */
  date: string | null
  items: PublicProgramItem[]
}

/**
 * What the church chose to show anyone (its "Public" user's
 * permissions): its own copies, never its read path. Empty: nothing.
 */
export interface PublicContent {
  sources: PublicSource[]
  programs: PublicProgram[]
}

export const NO_PUBLIC_CONTENT: PublicContent = { sources: [], programs: [] }
