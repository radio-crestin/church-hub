/** A WebAssembly module embedded with `with { type: 'file' }`: its path at runtime. */
declare module '*.wasm' {
  const path: string
  export default path
}
