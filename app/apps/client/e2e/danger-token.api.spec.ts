import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { contrastRatio } from './helpers/contrast'

/**
 * Delete, clear, stop and sign-out actions, and error messages, use the
 * `danger` token (DESIGN.md, "Colour has a job"), never a raw red palette
 * class: red is what is on the projector (`live`), so they have their own
 * rose, readable in both themes.
 */

const SRC = fileURLToPath(new URL('../src', import.meta.url))
const TOKENS = join(SRC, 'styles/tokens.css')

const RAW_RED =
  /\b(?:[a-z-]+:)*(?:bg|text|border|ring|outline|fill|stroke|divide|from|to)-(?:red|rose)-\d{2,3}\b/g

/**
 * Red that is neither an action nor an error, each for its own reason.
 * Everything else in src/ uses a token.
 */
const NOT_DANGER: Record<string, string> = {
  'features/auth/components/UserAvatar.tsx':
    'one of the avatar colours that tell people apart',
  'features/song-discovery/components/LyricsDiffView.tsx':
    "a diff's removed lines, paired with its green added lines",
  'features/song-history/components/SongHistoryEntryDetails.tsx':
    "a diff's before side, paired with its green after side",
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

/** The `--ch-<name>` values of one theme block of tokens.css. */
function themeTokens(css: string, selector: ':root' | '.dark') {
  const block = css.match(
    new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`),
  )?.[1]
  if (!block) throw new Error(`no ${selector} block in tokens.css`)
  return Object.fromEntries(
    [...block.matchAll(/--ch-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [
      m[1],
      m[2],
    ]),
  )
}

test.describe('The danger token', () => {
  test('no action or error uses a raw red palette class', () => {
    const offenders = sourceFiles(SRC).flatMap((file) => {
      // NOT_DANGER's keys use '/'; Windows paths use backslashes
      const name = relative(SRC, file).split(sep).join('/')
      if (name in NOT_DANGER) return []
      return readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          (line.match(RAW_RED) ?? []).map((cls) => `${name}:${i + 1} ${cls}`),
        )
    })
    expect(offenders).toEqual([])
  })

  for (const theme of [':root', '.dark'] as const) {
    test(`danger reads on every surface and never matches live (${theme})`, () => {
      const tokens = themeTokens(readFileSync(TOKENS, 'utf8'), theme)
      const surfaces = ['app', 'panel', 'field', 'raised', 'selected', 'hover']
      for (const surface of surfaces) {
        expect(
          contrastRatio(tokens.danger, tokens[surface]),
          `danger text on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
      expect(
        contrastRatio('#ffffff', tokens['danger-fill']),
        'white on danger-fill',
      ).toBeGreaterThanOrEqual(4.5)
      expect(tokens.danger).not.toBe(tokens.live)
      expect(tokens['danger-fill']).not.toBe(tokens['live-fill'])
    })
  }
})
