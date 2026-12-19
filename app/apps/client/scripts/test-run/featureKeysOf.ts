/**
 * Where a feature's name sits in a path, for each package: a client feature
 * or route, a server service or route, a shared package, a Tauri plugin, a
 * churchhub-backend module.
 */
const FEATURE_PATHS = [
  /^app\/apps\/client\/src\/features\/([^/]+)\//,
  /^app\/apps\/client\/src\/routes\/([^/.$_]+)/,
  /^app\/apps\/server\/src\/service\/([^/.]+)/,
  /^app\/apps\/server\/src\/routes\/([^/.]+?)(?:-permissions)?(?:\.ts|\/)/,
  /^app\/packages\/([^/]+)\//,
  /^app\/tauri-plugins\/tauri-plugin-([^/]+)\//,
  /^churchhub-backend\/src\/([^/.]+)/,
]

/** The feature a changed file belongs to, in kebab case (`songLinks` → `song-links`), if any. */
export function featureKeyOf(path: string): string | undefined {
  for (const pattern of FEATURE_PATHS) {
    const name = path.match(pattern)?.[1]
    if (name) return name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
  }
  return undefined
}
