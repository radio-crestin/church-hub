/**
 * Writes the nginx security headers of the public web app
 * (securityHeaders.ts): its pages', the landing page's demo's, which the
 * hub's own pages may frame, and a livestream's player's, which any website
 * may. Run at image build time, after `bun run build:public`:
 *
 *   bun deploy/writeSecurityHeaders.ts dist-public/index.html <out.conf> <demo-out.conf> <embed-out.conf>
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { securityHeaders } from './securityHeaders'

const [htmlPath, outPath, demoOutPath, embedOutPath] = process.argv.slice(2)
if (!htmlPath || !outPath || !demoOutPath || !embedOutPath) {
  throw new Error(
    'usage: writeSecurityHeaders.ts <index.html> <out.conf> <demo-out.conf> <embed-out.conf>',
  )
}

const indexHtml = readFileSync(htmlPath, 'utf8')

function write(path: string, headers: Record<string, string>): void {
  writeFileSync(
    path,
    Object.entries(headers)
      .map(([name, value]) => `add_header ${name} "${value}" always;\n`)
      .join(''),
  )
  process.stdout.write(
    `${path}: Content-Security-Policy: ${headers['Content-Security-Policy']}\n`,
  )
}

write(outPath, securityHeaders(indexHtml))
write(demoOutPath, securityHeaders(indexHtml, [], "'self'"))
write(embedOutPath, securityHeaders(indexHtml, [], '*'))
