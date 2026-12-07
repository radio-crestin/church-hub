/**
 * Writes the nginx security headers of the public web app
 * (securityHeaders.ts). Run at image build time, after `bun run build:public`:
 *
 *   bun deploy/writeSecurityHeaders.ts dist-public/index.html <out.conf>
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { securityHeaders } from './securityHeaders'

const [htmlPath, outPath] = process.argv.slice(2)
if (!htmlPath || !outPath) {
  throw new Error('usage: writeSecurityHeaders.ts <index.html> <out.conf>')
}

const headers = securityHeaders(readFileSync(htmlPath, 'utf8'))
writeFileSync(
  outPath,
  Object.entries(headers)
    .map(([name, value]) => `add_header ${name} "${value}" always;\n`)
    .join(''),
)
process.stdout.write(
  `Content-Security-Policy: ${headers['Content-Security-Policy']}\n`,
)
