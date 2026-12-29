import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

const HERE = dirname(fileURLToPath(import.meta.url))
const recorded = JSON.parse(
  readFileSync(join(HERE, 'fixtures/mixer-families/contract.json'), 'utf8'),
)

/** What the code says of a mixer family now (helpers/mixer-family-contract.ts). */
async function contractNow(family: string): Promise<unknown> {
  const { stdout } = await promisify(execFile)(
    'bun',
    [join(HERE, 'helpers/mixer-family-contract.ts'), family],
    { timeout: 60_000 },
  )
  return JSON.parse(stdout.slice(stdout.lastIndexOf('{"parameters"')))
}

/**
 * The X32 and the X Air as they were before the mixers got one common way
 * (T-438): every parameter with its range, every message a write sends and
 * the value read back, each address's target, scope and label, the strips,
 * solo switches, USB routing addresses and meter banks. Recorded from the
 * code before that change. A group that differs is something a church's
 * mixer gets or Church Hub says of it that changed: change the recording
 * only when that is what was asked.
 */
for (const family of ['x32', 'xair']) {
  test(`${family}: every address, message and rule is as recorded`, async () => {
    expect(await contractNow(family)).toEqual(recorded[family])
  })
}
