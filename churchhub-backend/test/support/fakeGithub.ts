import { createHash } from 'node:crypto'

const REPO = '/repos/radio-crestin/church-hub'
const DOWNLOADS = '/radio-crestin/church-hub/releases/download/'
const FILES_HOST = 'release-assets.githubusercontent.com'

interface FakeRelease {
  tag: string
  prerelease: boolean
  files: Map<string, Uint8Array>
}

const bytesOf = (content: string | Uint8Array) =>
  typeof content === 'string' ? new TextEncoder().encode(content) : content

/**
 * GitHub as the hub asks it: the API's releases, and each file's download,
 * redirected to GitHub's file host. What it says of a file and what it sends
 * can be made to differ.
 */
export class FakeGithub {
  latest = ''
  readonly releases: FakeRelease[] = []
  /** Sent instead of a file's published bytes, by `<tag>/<name>`. */
  readonly sent = new Map<string, Uint8Array>()
  /** Where a file's download is redirected instead, by `<tag>/<name>`. */
  readonly redirected = new Map<string, string>()
  /** When every file was last replaced. */
  updatedAt = Date.now() - 60 * 60 * 1000
  /** Set: the API answers no more until then (unix seconds). */
  limitedUntil = 0
  /** Every address asked. */
  readonly asked: string[] = []

  /** Publishes a version with the files a build makes, its latest.json among them. */
  publish(version: string, { prerelease = false, files = {} as Record<string, string | Uint8Array> } = {}) {
    const tag = `v${version}`
    const setup = `Church.Hub_${version}_x64-setup.exe`
    const release: FakeRelease = {
      tag,
      prerelease,
      files: new Map(
        Object.entries({
          [setup]: `setup ${version}`,
          [`${setup}.sig`]: 'sig',
          [`church-hub-windows-x64-v-${version}.exe`]: `setup ${version}`,
          'latest.json': JSON.stringify({
            version,
            notes: `notes of ${version}`,
            pub_date: '2026-12-26T10:00:00Z',
            platforms: {
              'windows-x86_64': {
                signature: `signed ${version}`,
                url: `https://elsewhere.test/any/${setup}`,
              },
            },
          }),
          'whats-new-en.mp4': `video ${version}`,
          ...files,
        }).map(([name, content]) => [name, bytesOf(content)])
      ),
    }
    this.releases.unshift(release)
    if (!prerelease) this.latest = tag
    return release
  }

  private asJson({ tag, prerelease, files }: FakeRelease) {
    return {
      tag_name: tag,
      draft: false,
      prerelease,
      published_at: '2026-12-26T10:00:00Z',
      body: `body of ${tag}`,
      assets: [...files].map(([name, bytes]) => ({
        name,
        size: bytes.byteLength,
        state: 'uploaded',
        digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}`,
        updated_at: new Date(this.updatedAt).toISOString(),
        browser_download_url: `https://elsewhere.test/${name}`,
      })),
    }
  }

  /** The answer, or null for a host that isn't GitHub's. */
  handle(request: Request): Response | null {
    const url = new URL(request.url)
    if (!['api.github.com', 'github.com', FILES_HOST].includes(url.host)) return null
    this.asked.push(request.url)
    if (url.host === 'api.github.com') return this.api(url)
    if (url.host === FILES_HOST) return this.file(url.pathname.slice(1))
    const path = url.pathname.slice(DOWNLOADS.length)
    return new Response(null, {
      status: 302,
      headers: { Location: this.redirected.get(path) ?? `https://${FILES_HOST}/${path}?token=x` },
    })
  }

  private api({ pathname }: URL): Response {
    if (this.limitedUntil) {
      return new Response('{}', {
        status: 403,
        headers: { 'x-ratelimit-reset': String(this.limitedUntil) },
      })
    }
    if (pathname === `${REPO}/releases`) return Response.json(this.releases.map((r) => this.asJson(r)))
    const tag = pathname.endsWith('/latest') ? this.latest : pathname.split('/').at(-1)
    const release = this.releases.find((candidate) => candidate.tag === tag)
    return release ? Response.json(this.asJson(release)) : new Response('{}', { status: 404 })
  }

  private file(path: string): Response {
    const [tag, name] = path.split('/')
    const bytes =
      this.sent.get(path) ?? this.releases.find((release) => release.tag === tag)?.files.get(name)
    if (!bytes) return new Response(null, { status: 404 })
    // No Content-Length, as a stream: the size is counted.
    return new Response(new Blob([bytes as BlobPart]).stream())
  }
}
