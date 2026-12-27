import { expect, test } from '@playwright/test'

import {
  MAX_TEXT,
  scrubSecrets,
  scrubSecretsIn,
  TRUNCATED,
} from '../../server/src/service/analytics/scrubSecrets'
import { maskSnapshot } from '../src/features/analytics/utils/maskSnapshot'

/**
 * The scrub every PostHog text goes through (client and server) stays fast
 * whatever it is given: its repetitions are bounded and long texts are cut.
 * The desktop app's Rust rules have the same test (scrub.rs). The screen
 * recording's own events carry no address either: posthog-js's
 * `$recording_started` names the address a URL trigger matched; the
 * recording gets the page's route instead.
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
  linkNames: 't:"'.repeat(33_334),
  quotedLink: `"t":"${'a'.repeat(100_000)}`,
  percents: '%41'.repeat(33_334),
  brokenPercents: '%E2%82'.repeat(16_667),
  base64: 'aB3+/'.repeat(20_000),
  pathWords: 'abc/'.repeat(25_000),
  mixedCase: 'aB'.repeat(50_000),
  escapedSpaces: '%20'.repeat(33_334),
  escapedQuotedNames: '%22password%22%3A%22'.repeat(5_000),
  escapedBearer: `Bearer${'%20'.repeat(33_334)}`,
  escapedAmpersands: 'x%26s='.repeat(16_667),
}

test('the PostHog scrub is fast and leaves no secret', async () => {
  await test.step('a 100 KB worst-case text scrubs in well under 100 ms, cut at 8 KB', async () => {
    scrubSecrets('warm up')
    for (const [name, text] of Object.entries(WORST_CASES)) {
      // The fastest of three: another program's turn on the CPU slows one of
      // them, a slow rule slows them all.
      const times = [1, 2, 3].map(() => {
        const start = performance.now()
        scrubSecrets(text)
        return performance.now() - start
      })
      expect(Math.min(...times), name).toBeLessThan(100)
      const scrubbed = scrubSecrets(text)
      expect(scrubbed.endsWith(TRUNCATED), name).toBe(true)
      expect(scrubbed.length, name).toBeLessThanOrEqual(
        MAX_TEXT + TRUNCATED.length,
      )
    }
  })

  await test.step('a secret is redacted after any name length and any spaces', async () => {
    const name = `${'a'.repeat(195)}token`
    expect(scrubSecrets(`${name}: value123`)).toBe(`${name}: <redacted>`)
    expect(scrubSecrets('password:          hunter2')).toBe(
      'password:          <redacted>',
    )
    expect(scrubSecrets('password          = hunter2')).toBe(
      'password          = <redacted>',
    )
    expect(scrubSecrets('Bearer      tok.abc')).toBe('Bearer      <redacted>')
  })

  await test.step('escaped JSON, quoted values, every cookie and any Authorization are redacted', async () => {
    expect(scrubSecrets('{\\"deviceToken\\":\\"abc\\"}')).toBe(
      '{\\"deviceToken\\":\\"<redacted>\\"}',
    )
    expect(scrubSecrets('"newPassword":"correct horse, battery staple"')).toBe(
      '"newPassword":"<redacted>"',
    )
    expect(scrubSecrets('Cookie: a=1; b=2; c=3')).toBe('Cookie: <redacted>')
    expect(
      scrubSecrets('Set-Cookie: sid=xyz; Path=/; HttpOnly\nnext line stays'),
    ).toBe('Set-Cookie: <redacted>\nnext line stays')
    expect(
      scrubSecrets('Authorization: Digest username="ion", nonce="n1"'),
    ).toBe('Authorization: <redacted>')
    expect(scrubSecrets('Authorization: Token abc123')).toBe(
      'Authorization: <redacted>',
    )
  })

  await test.step('random-looking runs go, in paths and text; built file names stay', async () => {
    const church =
      'AbCdEfGh12345678-Zx9yW8vU7tS6rQ5pO4nM3lK2jI1hG0fEdCbA_-zYxWv'
    expect(
      scrubSecrets(
        `GET https://r2.example/churches/${church}/snapshots/1.json.gz`,
      ),
    ).toBe('GET <address>/churches/<redacted>/snapshots/1.json.gz')
    expect(scrubSecrets('session a1B2c3D4e5F6g7H8i9J0k ended')).toBe(
      'session <redacted> ended',
    )
    const stackLine =
      'at WebSocketContext-B9xk2Lq1Zz8aaa9bbbb.js:12:3 in useAnalyticsConsent'
    expect(scrubSecrets(stackLine)).toBe(stackLine)
  })

  await test.step('percent-encoded secrets and links are decoded, then scrubbed', async () => {
    expect(scrubSecrets('sent password%3Dhunter2')).toBe(
      'sent password=<redacted>',
    )
    expect(scrubSecrets('twice password%253Dhunter2')).toBe(
      'twice password=<redacted>',
    )
    expect(
      scrubSecrets('open https%3A%2F%2Frelay.example%2Flisten%2Fh1abcdefgh'),
    ).toBe('open <address>/listen/<redacted>')
    expect(scrubSecrets('100%25 done, bad %E2%82 kept')).toBe(
      '100% done, bad %E2%82 kept',
    )
  })

  await test.step('decoding keeps every value whole: an escaped &, #, space or quote does not end it', async () => {
    expect(scrubSecrets('?token=abc%26def')).toBe('?token=<redacted>')
    expect(scrubSecrets('password%3Dab%23cd')).toBe('password=<redacted>')
    expect(
      scrubSecrets('open https%3A%2F%2Frelay.example%2Flisten%2Fh1abc%26defgh'),
    ).toBe('open <address>/listen/<redacted>')
    expect(scrubSecrets('?token=abc%C2%A0def')).toBe('?token=<redacted>')
    expect(scrubSecrets('?s=a%20b%22c%27d%3Ce%3Ef%2Cg%3Bh%0Ai%0Dj')).toBe(
      '?s=<redacted>',
    )
  })

  await test.step('decoded spaces, quotes and & still bound addresses, IPs, folders, Bearer tokens and names', async () => {
    expect(scrubSecrets('open%20https%3A%2F%2Fhost.example')).toBe(
      'open%20<address>',
    )
    expect(scrubSecrets('ip%2010.0.0.5')).toBe('ip%20<ip>')
    expect(scrubSecrets('%20C:%5CUsers%5Cbob')).toBe('%20~')
    expect(scrubSecrets('Bearer%20abc.def')).toBe('Bearer%20<redacted>')
    expect(scrubSecrets('x%26s=secret')).toBe('x%26s=<redacted>')
    expect(scrubSecrets('?token=abc%26def')).toBe('?token=<redacted>')
    expect(scrubSecrets('%22password%22%3A%22x%22')).toBe(
      '%22password%22:%22<redacted>%22',
    )
    expect(scrubSecrets('%22password%22%3A%22a%5C%22b%22 end')).toBe(
      '%22password%22:%22<redacted>%22 end',
    )
  })

  await test.step("a join link's bare t=…&g=… and its t, g, c token keys are redacted", async () => {
    expect(scrubSecrets('t=tokabc123def456&g=grp987654321zz')).toBe(
      't=<redacted>&g=<redacted>',
    )
    expect(scrubSecrets('g=grp987654321zz')).toBe('g=<redacted>')
    expect(scrubSecrets('{"t":"AbCdEfGh12345678","g":"short","c":"x"}')).toBe(
      '{"t":"<redacted>","g":"short","c":"x"}',
    )
    expect(scrubSecretsIn({ c: 'AbCdEfGh12345678', t: 'x' })).toEqual({
      c: '<redacted>',
      t: 'x',
    })
    expect(scrubSecrets('count=5 items')).toBe('count=5 items')
    expect(scrubSecrets('set t=5 now')).toBe('set t=5 now')
  })

  await test.step('a standard base64 key with + / = goes as one run', async () => {
    expect(
      scrubSecrets(
        'key MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAu1SU1L+7/abc== end',
      ),
    ).toBe('key <redacted> end')
  })

  await test.step('pass, auth, sid, session, jwt and key name a secret as a whole part of a name, not inside a word', async () => {
    expect(
      scrubSecrets(
        'db_pass=a1 userPass: a2 x-auth: a3 sid=a4 jwt: a5 apiKey=a6 sessionId=a7',
      ),
    ).toBe(
      'db_pass=<redacted> userPass: <redacted> x-auth: <redacted> sid=<redacted> jwt: <redacted> apiKey=<redacted> sessionId=<redacted>',
    )
    const ordinary = 'keyboard: qwerty compass=north bypass=yes monkey=1'
    expect(scrubSecrets(ordinary)).toBe(ordinary)
    expect(
      scrubSecretsIn({ userPass: 'a', session: 'b', keyboard: 'c' }),
    ).toEqual({ userPass: '<redacted>', session: '<redacted>', keyboard: 'c' })
  })

  await test.step('letter-only runs of 22 or more in both cases are tokens', async () => {
    expect(scrubSecrets('id ABcdEFghIJklMNopQRstUV end')).toBe(
      'id <redacted> end',
    )
    const ordinary = 'id abcdefghijklmnopqrstuvwxyz ABcdEFghIJklMNopQRstU'
    expect(scrubSecrets(ordinary)).toBe(ordinary)
  })

  await test.step('a secret or an email across the 8 KB cut is scrubbed before the cut', async () => {
    const pad = (before: number) => 'a '.repeat((MAX_TEXT - before) / 2)
    const key = scrubSecrets(`${pad(8)}sk-${'test'.repeat(5)} rest`)
    expect(key).toContain('<key>')
    expect(key).not.toContain('sk-te')
    const email = scrubSecrets(`${pad(6)}ion.pop@example.ro rest`)
    expect(email).not.toContain('ion')
    expect(email.endsWith(TRUNCATED)).toBe(true)
  })

  await test.step('a text up to 8 KB is scrubbed whole', async () => {
    const secret = 'deviceToken: dt9a8b7'
    const text = `${'x'.repeat(MAX_TEXT - secret.length - 1)} ${secret}`
    expect(scrubSecrets(text)).toBe(
      `${'x'.repeat(MAX_TEXT - secret.length - 1)} deviceToken: <redacted>`,
    )
  })

  await test.step("$recording_started's matched address becomes the page's route", () => {
    const page = 'app://church-hub/settings/privacy'
    const started = {
      type: 5,
      timestamp: 1,
      data: {
        tag: '$recording_started',
        payload: {
          reason: 'url_trigger_matched',
          matchedUrl: 'https://hub.example.ro/grace-church/settings?t=abc',
        },
      },
    }
    expect(maskSnapshot([started], page, {})).toEqual([
      {
        ...started,
        data: {
          tag: '$recording_started',
          payload: { reason: 'url_trigger_matched', matchedUrl: page },
        },
      },
    ])
  })
})
