/**
 * `db/fixtures/readFixtureFile.ts` in the browser build. Each embedded seed
 * fixture is a gzipped asset (browserServerBuild.ts) that registers its URL
 * here; the worker downloads the ones a database is seeded from before the
 * migrations run (loadFixtures). A fixture not loaded reads as none, so its
 * seed is skipped, as the server's seeds already do without one. The
 * library's first songs come inside the worker's script instead: a guest's
 * or the demo's start needs them at once, a download later on a slow link.
 * A build may leave the library out (the phone app ships no lyrics or Bible
 * text): its fixtures register without a URL and read as none, but for the
 * phone's first songs: the demo's, read from the public web app on the hub.
 */
const urls = new Map<string, string | null>()
const loaded = new Map<string, unknown>()
/** The fixtures carried in the script: their key → their JSON text. */
const carried = new Map<string, string>()

/** Called by each fixture's module: its file name → its asset URL, null when not shipped. */
export function registerFixture(
  name: string,
  url: string | null,
): string | null {
  urls.set(name, url)
  return url
}

/** Called by a fixture's module that carries its own text (no download). */
export function registerCarriedFixture(name: string, text: string): string {
  const key = `carried:${name}`
  carried.set(key, text)
  registerFixture(name, key)
  return key
}

/** A fixture's URL, null when the build left it out; throws on a name no module registered. */
function urlOf(name: string): string | null {
  const url = urls.get(name)
  if (url === undefined) throw new Error(`No fixture named ${name}`)
  return url
}

/** The URLs of the fixtures among `names` that the build ships. */
function shippedUrls(names: string[]): string[] {
  return names.flatMap((name) => urlOf(name) ?? [])
}

/** True when the build ships the named fixture. */
export function isFixtureShipped(name: string): boolean {
  return urlOf(name) !== null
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
  const text = carried.get(url)
  if (text !== undefined) return JSON.parse(text)
  return new Response(await bodyOf(url)).json()
}

/** Downloads the named fixtures (e.g. `default-songs.json`) for the seeds. */
export async function loadFixtures(names: string[]): Promise<void> {
  await Promise.all(
    shippedUrls(names).map(async (url) => {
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
  const url = urlOf(name)
  if (!url) return
  const body = await bodyOf(url, { priority: 'low' })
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
    shippedUrls(names).map(async (url) => {
      const response = await fetch(url)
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
