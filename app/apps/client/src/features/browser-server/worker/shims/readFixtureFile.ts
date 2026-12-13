/**
 * `db/fixtures/readFixtureFile.ts` in the browser build. Each embedded seed
 * fixture is a gzipped asset (browserServerBuild.ts) that registers its URL
 * here; the worker downloads the ones a database is seeded from before the
 * migrations run (loadFixtures). A fixture not loaded reads as none, so its
 * seed is skipped, as the server's seeds already do without one. A build
 * may leave one out (the phone app ships no lyrics or Bible text): it
 * registers without a URL and is never loaded.
 */
const urls = new Map<string, string | null>()
const loaded = new Map<string, unknown>()

/** Called by each fixture's module: its file name → its asset URL, null when not shipped. */
export function registerFixture(
  name: string,
  url: string | null,
): string | null {
  urls.set(name, url)
  return url
}

/** The shipped fixtures' URLs among `names`; throws on a name no module registered. */
function shippedUrls(names: string[]): string[] {
  return names.flatMap((name) => {
    const url = urls.get(name)
    if (url === undefined) throw new Error(`No fixture named ${name}`)
    return url ? [url] : []
  })
}

async function download(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok || !response.body) {
    throw new Error(`Fixture ${url}: ${response.status}`)
  }
  const body = url.endsWith('.gz')
    ? response.body.pipeThrough(new DecompressionStream('gzip'))
    : response.body
  return new Response(body).json()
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
