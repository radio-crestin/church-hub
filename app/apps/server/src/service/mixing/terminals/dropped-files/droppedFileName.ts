/** Names Windows keeps for devices, with or without an extension (`NUL`, `con.txt`). */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

/**
 * A dropped file's name as it is saved: its last path part, without
 * control characters (C0 and C1), bidirectional overrides that would show
 * it under another name, or the separators and reserved characters of any
 * system (`/ \ : * ? " < > |`); no leading dots, no trailing dots or
 * spaces (Windows drops them), never a Windows device name; at most 120
 * characters; `file` when nothing is left.
 */
export function droppedFileName(name: string): string {
  const last = name.split(/[\\/]/).pop() ?? ''
  const clean = last
    .replace(/[\u0000-\u001f\u007f-\u009f؜‎‏‪-‮⁦-⁩:*?"<>|]/g, '')
    .replace(/^[.\s]+/, '')
    .slice(0, 120)
    .replace(/[.\s]+$/, '')
  if (!clean) return 'file'
  return WINDOWS_RESERVED.test(clean) ? `_${clean}` : clean
}
