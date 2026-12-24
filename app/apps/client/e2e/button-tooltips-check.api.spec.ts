import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../scripts/check-button-tooltips.ts',
)

/** Runs lint's check on a folder holding one component that draws this. */
function check(jsx: string) {
  const folder = mkdtempSync(join(tmpdir(), 'church-hub-tooltips-'))
  try {
    writeFileSync(
      join(folder, 'Sample.tsx'),
      `export const Sample = () => (<>${jsx}</>)`,
    )
    return spawnSync('bun', [SCRIPT, folder], {
      encoding: 'utf8',
      timeout: 60_000,
    })
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

const REFUSED = {
  'an icon button without a name': '<button onClick={save}><Check /></button>',
  'a symbol for its only text': '<Button onClick={close}>×</Button>',
  'a label hidden on a narrow window':
    '<button><Plus /><span className="hidden sm:inline">{t("add")}</span></button>',
  'an icon that opens a page': '<Link to="/songs"><Music /></Link>',
  'a role="button" without a name': '<div role="button"><Copy /></div>',
  "the browser's own tooltip": '<button title={t("save")}>{t("save")}</button>',
}

const ACCEPTED = {
  'an icon button with a name':
    '<button aria-label={t("save")}><Check /></button>',
  'an icon button with a tooltip':
    '<button data-tooltip={t("save")}><Check /></button>',
  'a button with words': '<button><Check />{t("save")}</button>',
  'a frame, named by its title': '<iframe title={t("page")} />',
}

test('lint refuses a button that leaves the user guessing', () => {
  for (const [what, jsx] of Object.entries(REFUSED)) {
    const { status, stderr } = check(jsx)
    expect(status, what).toBe(1)
    expect(stderr, what).toContain('Sample.tsx:1')
  }
})

test('lint accepts a button with words, a name or a tooltip', () => {
  for (const [what, jsx] of Object.entries(ACCEPTED)) {
    expect(check(jsx).status, what).toBe(0)
  }
})
