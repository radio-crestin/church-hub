/** A row's text names this strip: "Lead Vox" in "Lead Vox rings at 2.5 kHz", whole words, any case. */
export function rowMentions(text: string, name: string): boolean {
  const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (!escaped) return false
  return new RegExp(
    `(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`,
    'iu',
  ).test(text)
}
