import { createHash } from 'node:crypto'

/**
 * The public web app's security headers, for its index.html: a CSP that
 * allows the page's inline scripts by their sha256 hashes only (no
 * 'unsafe-inline' for scripts). nginx sends them (writeSecurityHeaders.ts),
 * and the e2e suite's web app server too (e2e/helpers/public-app.ts), so
 * every web app spec runs under the policy production has. `extraSources`
 * adds sources to connect-src, img-src, media-src and frame-src: the specs'
 * own services and the web app itself, which listen on plain http on this
 * machine (production's are https). `framedBy`: who may
 * show the page in a frame: nobody; for the landing page's demo (`/demo`
 * and `/demo/screen`, docs/landing-demo.md) the hub's own pages; for a
 * livestream's player (`/embed/<id>`, docs/livestream-hub.md) any website.
 */
export function securityHeaders(
  indexHtml: string,
  extraSources: string[] = [],
  framedBy: "'none'" | "'self'" | '*' = "'none'",
): Record<string, string> {
  const extra = extraSources.map((source) => ` ${source}`).join('')
  const hashes = [
    ...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g),
  ]
    .map((match) => match[1])
    .filter((body) => body.trim() !== '')
    .map(
      (body) =>
        `'sha256-${createHash('sha256').update(body).digest('base64')}'`,
    )

  // 'wasm-unsafe-eval': the browser server (T-175) runs sqlite-wasm; it
  // allows compiling WebAssembly only, never eval of script.
  // connect-src https: a join link may name a self-hosted sync service and its
  // bucket, so the hosts are not known at build time. img-src and media-src
  // https: likewise for the backgrounds a church publishes to its bucket, which
  // a shared screen's viewer draws (T-3028). media-src data: hls.js opens its
  // subtitle tracks on an empty `data:,WEBVTT` file.
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https:${extra}`,
    `media-src 'self' data: blob: https:${extra}`,
    "font-src 'self' data:",
    `connect-src 'self' https:${extra}`,
    // frame-src https: a church's custom sidebar pages (a calendar, a
    // YouTube video) are any site it names, shown in a sandboxed iframe.
    // Without it every one stays blank; a site that refuses frames
    // (WhatsApp) opens in a new tab instead.
    `frame-src https:${extra}`,
    // blob: PostHog's bundled session recorder (rrweb) starts its helper
    // worker from a blob the page itself makes.
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${framedBy}`,
  ].join('; ')

  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000',
  }
}

/**
 * A short fingerprint of the headers (without index.html's script hashes,
 * which follow the build). The public build mixes it into every script's
 * file name (publicAppBuild.ts): files under /assets/ are cached for a year
 * with the headers they were served with, so a policy change must rename
 * them, or browsers and the service worker keep the old policy.
 */
export function securityPolicyVersion(): string {
  return createHash('sha256')
    .update(JSON.stringify(securityHeaders('')))
    .digest('hex')
    .slice(0, 12)
}
