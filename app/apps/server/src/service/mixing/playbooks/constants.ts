/** A playbook id: lowercase letters, digits and dashes, as in "line-check". */
export const PLAYBOOK_ID = /^[a-z0-9][a-z0-9-]{0,63}$/

/** The `---` frontmatter block at the top of a playbook. */
export const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/** Runs older than this leave the inbox (and the table). */
export const RUN_MAX_AGE_MS = 12 * 60 * 60 * 1000
