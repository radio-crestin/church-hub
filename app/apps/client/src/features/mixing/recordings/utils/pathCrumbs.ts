/** A folder's path as breadcrumbs, each with the path it opens: "/", "home", "tibi" (or "C:\\", "Users"). */
export function pathCrumbs(path: string): { name: string; path: string }[] {
  const separator = path.includes('\\') ? '\\' : '/'
  const parts = path.split(separator).filter(Boolean)
  const rooted = path.startsWith(separator)
  const crumbs = parts.map((name, i) => {
    const joined = parts.slice(0, i + 1).join(separator)
    const full = rooted ? `${separator}${joined}` : joined
    return { name, path: i === 0 && !rooted ? `${full}${separator}` : full }
  })
  return rooted ? [{ name: separator, path: separator }, ...crumbs] : crumbs
}
