/** Stem names (file names without extension) without what they all share ("Song - ", "Rehearsal_") and a leading track number. */
export function cleanStemNames(bases: string[]): string[] {
  let prefix =
    bases.length > 1
      ? bases.reduce((p, b) => {
          let i = 0
          while (i < p.length && i < b.length && p[i] === b[i]) i++
          return p.slice(0, i)
        })
      : ''
  // Cut only after a separator (" - ", "_", "-"), not a space, so "Kick In"/"Kick Out" keep "Kick".
  const cut = Math.max(
    ...[' - ', '_', '-'].map((sep) => {
      const i = prefix.lastIndexOf(sep)
      return i < 0 ? 0 : i + sep.length
    }),
  )
  prefix = prefix.slice(0, cut)
  return bases.map((b) => {
    const name = b
      .slice(prefix.length)
      .replace(/^\s*\d{1,3}\s*[-_.)]?\s+|^\d{1,3}[-_.]/, '')
      .replace(/^[-_ ]+/, '')
      .trim()
    return name || b
  })
}
