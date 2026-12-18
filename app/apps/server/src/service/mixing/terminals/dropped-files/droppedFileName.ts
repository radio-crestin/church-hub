/**
 * A dropped file's name as it is saved: its last path part, without
 * control characters or the separators and reserved characters of any
 * system (`/ \ : * ? " < > |`), no leading dots, at most 120 characters;
 * `file` when nothing is left.
 */
export function droppedFileName(name: string): string {
  const last = name.split(/[\\/]/).pop() ?? ''
  const clean = last
    .replace(/[\u0000-\u001f\u007f:*?"<>|]/g, '')
    .replace(/^[.\s]+/, '')
    .trim()
    .slice(0, 120)
    .trim()
  return clean || 'file'
}
