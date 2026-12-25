/**
 * A single categorized change within a released version.
 * `scope` is the conventional-commit scope (e.g. "auth", "songs"), or null.
 */
export interface ChangeEntry {
  scope: string | null
  message: string
}

/**
 * The release notes for one application version. Generated from git history
 * (see app/scripts/generate-changelog.ts) and bundled into the app as
 * changelog.json, optionally augmented at runtime from the GitHub Releases API.
 */
export interface VersionNotes {
  version: string
  date: string | null
  features: ChangeEntry[]
  bugFixes: ChangeEntry[]
  changes: ChangeEntry[]
  /**
   * The same version told plainly for the people using the app, in English
   * and Romanian, written by the agent cutting the release (written-notes.json,
   * the release-notes skill). Shown instead of the commit list when present.
   */
  written?: WrittenNotes
}

/** One change of the "What's new" window: a few words and a sentence. */
export interface Highlight {
  title: string
  text: string
}

/** Plain-language notes, one sentence per item. */
export interface WrittenNotesInLanguage {
  /** The five or six changes people see first; none before v0.1.119. */
  highlights?: Highlight[]
  /** How long the video about them lasts, once it is made. */
  videoSeconds?: number
  features: string[]
  bugFixes: string[]
}

export interface WrittenNotes {
  en: WrittenNotesInLanguage
  ro: WrittenNotesInLanguage
}

export type WrittenNotesLanguage = keyof WrittenNotes

export type ChangeCategory = 'features' | 'bugFixes' | 'changes'
