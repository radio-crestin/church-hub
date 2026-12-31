import { realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { reloadInImportLoop } from '../reloadInImportLoop'

/**
 * Whoever works on the app changes a word and sees it in the page they have
 * open. Most of the app's files import each other in a loop; one of those,
 * changed, used to fail the page ("usePermissions must be used within a
 * PermissionsProvider"). Here a small app with such a loop, on the real dev
 * server.
 */

const FILES = {
  'index.html':
    '<p id="looped"></p><p id="alone"></p><script type="module" src="/main.ts"></script>',
  // The loop: main → looped → church → main.
  'main.ts': `import { church } from './church'
import { showLooped } from './looped'
import './alone'
church.name = 'Betania'
showLooped()`,
  'church.ts': `export const church = { name: 'no church' }
export const openAgain = () => import('./main')`,
  'looped.ts': `import { church } from './church'
export const showLooped = () => {
  document.getElementById('looped')!.textContent = 'First word, ' + church.name
}
import.meta.hot!.accept((changed) => changed!.showLooped())`,
  'alone.ts': `document.getElementById('alone')!.textContent = 'First word'
import.meta.hot!.accept()`,
}

let folder: string
let server: ViteDevServer

/** Changes the word in one file, as an editor saves it. */
const changeWord = (file: 'looped.ts' | 'alone.ts') =>
  writeFileSync(
    join(folder, file),
    FILES[file].replace('First word', 'Changed word'),
  )

test.beforeEach(async ({ page }) => {
  // Its real path, as Vite names its files: the temp folder is a link on a Mac
  // (/var) and a short name on GitHub's Windows (RUNNER~1), which Vite refuses.
  folder = realpathSync.native(makeTempDir('church-hub-import-loop-'))
  for (const [file, text] of Object.entries(FILES)) {
    writeFileSync(join(folder, file), text)
  }
  server = await createServer({
    root: folder,
    configFile: false,
    logLevel: 'error',
    plugins: [reloadInImportLoop()],
    server: { host: '127.0.0.1', port: 0 },
  })
  await server.listen()
  const connected = page.waitForEvent('console', (message) =>
    message.text().includes('[vite] connected'),
  )
  await page.goto(server.resolvedUrls?.local[0] ?? '')
  await connected
  await expect(page.locator('#looped')).toHaveText('First word, Betania')
  // Gone once the page loads again.
  await page.evaluate(() => {
    document.title = 'the page as opened'
  })
})
test.afterEach(async () => {
  await server.close()
  removeTempDir(folder)
})

test('a changed word in a file of an import loop shows, and the page still works', async ({
  page,
}) => {
  changeWord('looped.ts')
  await expect(page.locator('#looped')).toHaveText('Changed word, Betania')
})

test('a changed word in a file outside the loop shows without a reload', async ({
  page,
}) => {
  changeWord('alone.ts')
  await expect(page.locator('#alone')).toHaveText('Changed word')
  await expect(page).toHaveTitle('the page as opened')
})
