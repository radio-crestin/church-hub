/**
 * `db/fixtures/readFixtureFile.ts` in the browser build. Each embedded seed
 * fixture is a gzipped asset (browserServerBuild.ts) that registers its URL
 * here; the worker downloads the ones a database is seeded from before the
 * migrations run (loadFixtures). A fixture not loaded reads as none, so its
 * seed is skipped, as the server's seeds already do without one.
 */
const urls = new Map<string, string>()
const loaded = new Map<string, unknown>()

/** Called by each fixture's module: its file name → its asset URL. */
export function registerFixture(name: string, url: string): string {
  urls.set(name, url)
  return url
}

function urlOf(name: string): string {
  const url = urls.get(name)
  if (!url) throw new Error(`No fixture named ${name}`)
  return url
}

/** A fixture's text as it downloads, unzipped. */
async function bodyOf(
  url: string,
  init?: RequestInit,
): Promise<ReadableStream<Uint8Array>> {
  const response = await fetch(url, init)
  if (!response.ok || !response.body) {
    throw new Error(`Fixture ${url}: ${response.status}`)
  }
  return url.endsWith('.gz')
    ? response.body.pipeThrough(new DecompressionStream('gzip'))
    : response.body
}

async function download(url: string): Promise<unknown> {
  return new Response(await bodyOf(url)).json()
}

/** Downloads the named fixtures (e.g. `default-songs.json`) for the seeds. */
export async function loadFixtures(names: string[]): Promise<void> {
  await Promise.all(
    names.map(async (name) => {
      const url = urlOf(name)
      loaded.set(url, await download(url))
    }),
  )
}

/**
 * Reads a fixture of one JSON value per line (`.ndjson`) as it downloads,
 * at least `batch` values at a time (the last batch fewer), at low priority:
 * what the page asks for downloads first. Leaving the loop early cancels
 * the download.
 */
export async function* readFixtureLines<T>(
  name: string,
  batch: number,
): AsyncGenerator<T[]> {
  const body = await bodyOf(urlOf(name), { priority: 'low' })
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  let values: T[] = []
  try {
    for (;;) {
      const { done, value } = await reader.read()
      const lines = (rest + (value ?? '')).split('\n')
      rest = done ? '' : (lines.pop() ?? '')
      for (const line of lines) if (line) values.push(JSON.parse(line) as T)
      if (values.length >= batch || (done && values.length > 0)) {
        yield values
        values = []
      }
      if (done) return
    }
  } finally {
    await reader.cancel()
  }
}

/**
 * Downloads the named fixtures into the browser's HTTP cache (their files
 * are immutable), without reading them: loadFixtures then finds them there.
 */
export async function prefetchFixtures(names: string[]): Promise<void> {
  await Promise.all(
    names.map(async (name) => {
      const response = await fetch(urlOf(name))
      await response.arrayBuffer()
    }),
  )
}

/** Lets go of the fixtures once the seeds have read them. */
export function unloadFixtures(): void {
  loaded.clear()
}

export function readFixtureFile<T>(embeddedPath: unknown): T {
  return (loaded.get(embeddedPath as string) ?? []) as T
}
