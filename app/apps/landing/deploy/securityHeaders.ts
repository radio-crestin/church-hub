import { createHash } from 'node:crypto'

import { SITE_URL } from '../src/site'

/**
 * The landing page's security headers, for one of its pages: a CSP that
 * allows the page's inline scripts by their sha256 hashes only. nginx sends
 * them (writeSecurityHeaders.ts), and so does the e2e suite's landing server
 * (e2e/helpers/landing-page.ts), so the specs run under production's policy.
 * connect-src: the download buttons ask the hub for the newest release
 * (src/client/downloads.ts), the GitHub buttons api.github.com for the star
 * count (src/client/stars.ts). The inline scripts are the language
 * redirect and the theme (src/pages/languageScript.ts, themeScript.ts).
 */
export function securityHeaders(pageHtml: string): Record<string, string> {
  const hashes = [
    ...pageHtml.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g),
  ]
    .filter(
      // Data, never run: structured data and the page's release JSON.
      ([, attributes]) => !/type="application\/(ld\+)?json"/.test(attributes),
    )
    .map(([, , body]) => body)
    .filter((body) => body.trim() !== '')
    .map(
      (body) =>
        `'sha256-${createHash('sha256').update(body).digest('base64')}'`,
    )
    // Both pages run the same script: one source each.
    .filter((hash, index, all) => all.indexOf(hash) === index)

  const csp = [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${SITE_URL} https://api.github.com`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')

  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000',
  }
}
