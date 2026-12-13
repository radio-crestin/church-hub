import { expect, test } from '@playwright/test'

import {
  MAX_TEXT,
  scrubSecrets,
  TRUNCATED,
} from '../../server/src/service/analytics/scrubSecrets'

/**
 * The scrub every PostHog text goes through (client and server) stays fast
 * whatever it is given: its repetitions are bounded and long texts are cut.
 * The desktop app's Rust rules have the same test (scrub.rs).
 */

const WORST_CASES = {
  letters: 'a'.repeat(100_000),
  dashed: `${'a-'.repeat(50_000)}:`,
  secretWords: `${'token-'.repeat(16_667)} `,
  keyNames: `${'x-api-key'.repeat(11_112)}"  `,
  backslashes: `C:${'\\'.repeat(100_000)}x`,
  ats: 'a@'.repeat(50_000),
  dots: `${'a.'.repeat(50_000)}@`,
  ampersands: '&a'.repeat(50_000),
  spaces: `Bearer${' '.repeat(100_000)}`,
}

test('a 100 KB worst-case text scrubs in well under 100 ms, cut at 8 KB', () => {
  scrubSecrets('warm up')
  for (const [name, text] of Object.entries(WORST_CASES)) {
    const start = performance.now()
    const scrubbed = scrubSecrets(text)
    const took = performance.now() - start
    expect(took, name).toBeLessThan(100)
    expect(scrubbed.endsWith(TRUNCATED), name).toBe(true)
    expect(scrubbed.length, name).toBeLessThanOrEqual(
      MAX_TEXT + TRUNCATED.length,
    )
  }
})

test('a secret is redacted after any name length and any spaces', () => {
  const name = `${'a'.repeat(195)}Token`
  expect(scrubSecrets(`${name}: value123`)).toBe(`${name}: <redacted>`)
  expect(scrubSecrets('password:          hunter2')).toBe(
    'password:          <redacted>',
  )
  expect(scrubSecrets('password          = hunter2')).toBe(
    'password          = <redacted>',
  )
  expect(scrubSecrets('Bearer      tok.abc')).toBe('Bearer <redacted>')
})

test('a secret or an email across the 8 KB cut is scrubbed before the cut', () => {
  const pad = (before: number) => 'a '.repeat((MAX_TEXT - before) / 2)
  const key = scrubSecrets(`${pad(8)}sk-${'test'.repeat(5)} rest`)
  expect(key).toContain('<key>')
  expect(key).not.toContain('sk-te')
  const email = scrubSecrets(`${pad(6)}ion.pop@example.ro rest`)
  expect(email).not.toContain('ion')
  expect(email.endsWith(TRUNCATED)).toBe(true)
})

test('a text up to 8 KB is scrubbed whole', () => {
  const secret = 'deviceToken: dt9a8b7'
  const text = `${'x'.repeat(MAX_TEXT - secret.length - 1)} ${secret}`
  expect(scrubSecrets(text)).toBe(
    `${'x'.repeat(MAX_TEXT - secret.length - 1)} deviceToken: <redacted>`,
  )
})
