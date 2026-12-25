import { execFile, execFileSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  captionsOf,
  MADE_FROM_FILE,
  RELEASE_FILES,
} from '../scripts/whats-new/videoFiles'
import { renderWrittenNotes } from '../src/features/release-notes/service/writtenNotesBlock'

/**
 * T-044: the agent cutting a release writes its notes in plain English and
 * Romanian (written-notes.json); release.sh refuses a version without them.
 * generate-changelog.ts puts them in the CHANGELOG.md section the release CI
 * copies into the GitHub release, and the app shows them on the updates page
 * (GitHub stood in by a route), which offers only newer versions.
 *
 * T-388: nor without the highlights and the two videos of its "What's new"
 * window, which go on its GitHub release (whatsNew.ts).
 */

const REPO_DIR = fileURLToPath(new URL('../../../..', import.meta.url))
const run = promisify(execFile)

const WRITTEN = {
  en: {
    features: ['Song slides now appear on the projector much faster.'],
    bugFixes: [
      'Each display shows its number and name again when you press Identify.',
    ],
  },
  ro: {
    features: ['Cântările apar pe proiector mult mai repede.'],
    bugFixes: [
      'La Identifică, fiecare ecran își arată din nou numărul și numele.',
    ],
  },
}

/** A version newer than any release, so never in the bundled notes. */
const UNRELEASED_VERSION = '99.0.0'

/** GitHub's releases, with `version` carrying the written notes. */
async function routeGithub(page: Page, version: string) {
  await page.route('https://api.github.com/**', (route) =>
    route.fulfill({
      json: [
        {
          tag_name: `v${version}`,
          name: `v${version}`,
          // The release body: the version's CHANGELOG.md section, as generate-changelog.ts writes it.
          body: `# Church Hub v${version}\n\n---\n\n${renderWrittenNotes(WRITTEN).join('\n')}`,
          html_url: `https://github.com/radio-crestin/church-hub/releases/tag/v${version}`,
          published_at: '2026-11-22T10:00:00Z',
          draft: false,
          prerelease: false,
          assets: [],
        },
      ],
    }),
  )
}

test('release.sh refuses a version whose notes are not written; the updates page shows a new version with them, never a pre-release of the running one', async ({
  page,
}) => {
  // release.sh runs on macOS and Linux.
  if (process.platform !== 'win32') await releaseShRefusesUnwrittenNotes()
  await updatesPageShowsWrittenNotes(page)
})

test('a version goes out only with its highlights and the videos made of them, in both languages', async () => {
  test.skip(process.platform === 'win32', 'release.sh runs on macOS and Linux')
  const dir = mkdtempSync(join(tmpdir(), 'whats-new-release-'))
  const notesFile = join(dir, 'notes.json')
  const ghCalls = join(dir, 'gh-calls')
  const onRelease = join(dir, 'on-release')
  writeFileSync(onRelease, 'latest.json\n')
  // GitHub, stood in: keeps what it was asked and lists the release's files.
  const gh = join(dir, 'gh')
  writeFileSync(
    gh,
    `#!/bin/sh\necho "$@" >> '${ghCalls}'\ncat '${onRelease}'\n`,
  )
  chmodSync(gh, 0o755)
  const env = {
    ...process.env,
    PATH: `${dir}:${process.env.PATH}`,
    HOME: dir,
    XDG_CACHE_HOME: join(dir, 'cache'),
    CHURCH_HUB_WRITTEN_NOTES_FILE: notesFile,
  }
  const whatsNew = async (command: string) => {
    const script = join(REPO_DIR, 'app/scripts/release/whatsNew.ts')
    const { stderr } = await run('bun', [script, command, UNRELEASED_VERSION], {
      env,
      timeout: 60_000,
    }).catch((error: { stderr: string }) => error)
    return stderr
  }
  const write = (english: string[], romanian: string[], seconds?: number) => {
    const inLanguage = (language: 'en' | 'ro', titles: string[]) => ({
      ...WRITTEN[language],
      highlights: titles.map((title) => ({ title, text: `${title}.` })),
      ...(seconds && { videoSeconds: seconds }),
    })
    const notes = {
      en: inLanguage('en', english),
      ro: inLanguage('ro', romanian),
    }
    writeFileSync(notesFile, JSON.stringify({ [UNRELEASED_VERSION]: notes }))
    return notes
  }
  const cache =
    process.platform === 'darwin'
      ? join(dir, 'Library/Caches')
      : join(dir, 'cache')
  const videos = join(cache, 'church-hub-dev/whats-new', UNRELEASED_VERSION)

  try {
    write([], [])
    expect(await whatsNew('check')).toContain('needs 1 to 6 highlights')
    write(['Songs', 'Music'], ['Cântări'])
    expect(await whatsNew('check')).toContain(
      '2 highlights in English and 1 in Romanian',
    )
    const notes = write(['Songs', 'Music'], ['Cântări', 'Muzică'], 40)
    expect(await whatsNew('check')).toContain('its videos are not made')

    mkdirSync(videos, { recursive: true })
    for (const name of RELEASE_FILES) writeFileSync(join(videos, name), name)
    writeFileSync(join(videos, MADE_FROM_FILE), captionsOf(notes))
    expect(await whatsNew('check')).toBe('')

    // The words changed since the videos were made: nothing goes up.
    write(['Songs', 'Quick edit'], ['Cântări', 'Editare rapidă'], 40)
    expect(await whatsNew('upload')).toContain('show older highlights')
    expect(existsSync(ghCalls)).toBe(false)

    write(['Songs', 'Music'], ['Cântări', 'Muzică'], 40)
    expect(await whatsNew('upload')).toBe('')
    const uploaded = readFileSync(ghCalls, 'utf8')
    expect(uploaded).toContain(`release upload v${UNRELEASED_VERSION}`)
    for (const name of RELEASE_FILES)
      expect(uploaded).toContain(join(videos, name))

    expect(await whatsNew('released')).toContain('lacks whats-new-en.mp4')
    writeFileSync(onRelease, ['latest.json', ...RELEASE_FILES].join('\n'))
    expect(await whatsNew('released')).toBe('')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

async function releaseShRefusesUnwrittenNotes() {
  // Before any change: the check comes first, then lists the commits to write from.
  const result = await run(
    'bash',
    [join(REPO_DIR, 'scripts/release.sh'), '99.0.0'],
    {
      cwd: REPO_DIR,
      timeout: 60_000,
    },
  ).catch((error: { code: number; stderr: string }) => error)
  expect('code' in result && result.code).toBe(1)
  expect(result.stderr).toContain('no release notes for v99.0.0 yet')
  expect(result.stderr).toContain('written-notes.json')
  // The commits since the last tag: none when the suite runs on the tag itself.
  const lastTag = git([
    'describe',
    '--tags',
    '--abbrev=0',
    '--match',
    'v[0-9]*',
  ])
  expect(result.stderr).toContain(`The commits since ${lastTag}:`)
  expect(result.stderr).toContain(
    git(['log', '--no-merges', '--format=- %s', `${lastTag}..HEAD`]),
  )
}

function git(args: string[]): string {
  return execFileSync('git', args, {
    cwd: REPO_DIR,
    encoding: 'utf-8',
    timeout: 10_000,
  }).trim()
}

async function updatesPageShowsWrittenNotes(page: Page) {
  await setAppLanguage(page, 'en')
  // The comparator is semver: a beta of the current version is older than
  // the current version, however the naive digit-by-digit reading saw it.
  await page.goto('/settings/updates')
  const currentVersion = await page.evaluate(() => window.__appVersion)
  await routeGithub(page, `${currentVersion}-beta.2`)
  await page.reload()
  const updates = page.getByTestId('update-panel')
  await expect(updates).toBeVisible({ timeout: 10000 })
  const check = updates.getByTestId('update-check-now')
  await check.click()
  await expect(check).toBeEnabled({ timeout: 15000 })
  await expect(updates.getByTestId('update-new-version')).toHaveCount(0)
  await expect(updates.getByTestId('update-available')).toHaveCount(0)
  await page.unroute('https://api.github.com/**')

  await routeGithub(page, UNRELEASED_VERSION)
  await page.goto('/settings/updates')
  const panel = page.getByTestId('update-panel')
  await expect(panel).toBeVisible({ timeout: 10000 })
  await panel.getByTestId('update-check-now').click()
  await expect(panel.getByTestId('update-new-version')).toHaveText('v99.0.0', {
    timeout: 15000,
  })

  const card = panel.getByTestId('update-version-notes')
  await expect(card).toContainText(WRITTEN.en.features[0])
  await expect(card).toContainText(WRITTEN.en.bugFixes[0])
  // The commit list stays on GitHub.
  await expect(card).not.toContainText('T-158')
  await expect(card).not.toContainText('church-hub-notes')
}
