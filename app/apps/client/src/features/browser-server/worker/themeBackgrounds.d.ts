/** The built-in themes' backgrounds: each file's URL by its name (themeBackgroundsBuild.ts). */
declare module 'virtual:theme-backgrounds' {
  const urls: Record<string, string>
  export default urls
}

/** The built-in gallery files by id (defaultBackgroundsBuild.ts). */
declare module 'virtual:default-backgrounds' {
  const files: Record<string, { url: string; size: number; addedAt: number }>
  export default files
}
