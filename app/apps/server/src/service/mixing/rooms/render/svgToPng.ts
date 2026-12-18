import interLatinExt from '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2' with {
  type: 'file',
}
import interLatin from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2' with {
  type: 'file',
}
import { initWasm, Resvg } from '@resvg/resvg-wasm'
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm' with { type: 'file' }

const readBytes = async (path: string) =>
  new Uint8Array(await Bun.file(path).arrayBuffer())

/**
 * resvg (WebAssembly, no native module, so the compiled sidecar runs it on
 * every OS) and Inter, embedded in the sidecar: loaded once, on first use.
 */
let ready: Promise<Uint8Array[]> | null = null

function loadRasteriser(): Promise<Uint8Array[]> {
  ready ??= initWasm(readBytes(resvgWasm)).then(() =>
    Promise.all([interLatin, interLatinExt].map(readBytes)),
  )
  return ready
}

/** An SVG drawn as a PNG, its text in Inter (Latin, with Romanian diacritics). */
export async function svgToPng(svg: string): Promise<Uint8Array> {
  const fontBuffers = await loadRasteriser()
  const resvg = new Resvg(svg, {
    font: {
      fontBuffers,
      defaultFontFamily: 'Inter Variable',
      sansSerifFamily: 'Inter Variable',
    },
  })
  const image = resvg.render()
  const png = image.asPng()
  image.free()
  resvg.free()
  return png
}
