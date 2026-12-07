/**
 * Writes the nginx security headers of the landing page (securityHeaders.ts).
 * Its pages share one policy: the inline scripts of both are allowed. Run at
 * image build time, after `bun run build`:
 *
 *   bun deploy/writeSecurityHeaders.ts <out.conf> dist/index.html dist/en/index.html
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { securityHeaders } from './securityHeaders'

const [outPath, ...pages] = process.argv.slice(2)
if (!outPath || pages.length === 0) {
  throw new Error('usage: writeSecurityHeaders.ts <out.conf> <page.html>...')
}

const headers = securityHeaders(
  pages.map((page) => readFileSync(page, 'utf8')).join('\n'),
)
writeFileSync(
  outPath,
  Object.entries(headers)
    .map(([name, value]) => `add_header ${name} "${value}" always;\n`)
    .join(''),
)
process.stdout.write(
  `Content-Security-Policy: ${headers['Content-Security-Policy']}\n`,
)
