/** A font embedded with `with { type: 'file' }`: its path at runtime. */
declare module '*.woff2' {
  const path: string
  export default path
}
