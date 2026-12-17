import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * The iPhone and Android apps showed Tauri's default icon and the name
 * "church-hub": `tauri ios init` and `tauri android init` write Tauri's
 * template icons into the generated projects (app/tauri/gen/, not committed)
 * and nothing put the app's own icons there. copyPhoneIcons.ts copies them in
 * before every phone dev and build, and the phone apps are named Church Hub
 * while the iOS build's file names keep church-hub.
 */

const APP_DIR = fileURLToPath(new URL('../../..', import.meta.url))
const TAURI_DIR = join(APP_DIR, 'tauri')
const COPY_STEP = 'bun scripts/mobile/copyPhoneIcons.ts'

const PHONE_PROJECTS = [
  {
    icons: 'icons/ios',
    project: 'gen/apple/Assets.xcassets/AppIcon.appiconset',
  },
  { icons: 'icons/android', project: 'gen/android/app/src/main/res' },
]

/** The files under a folder, as paths relative to it. */
const filesIn = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) =>
    statSync(join(dir, file)).isFile(),
  )

const readJson = (file: string) =>
  JSON.parse(readFileSync(join(TAURI_DIR, file), 'utf8'))

/** A file the template wrote, which the copy must replace or leave alone. */
function writeTemplateFile(file: string, content = 'template') {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

test('the phone apps get their icons (no alpha on iOS) before every dev and build, and are named Church Hub', async () => {
  await test.step('a freshly generated phone project gets the app icons', () => {
    const app = makeTempDir('phone-icons-')
    try {
      for (const script of ['copyPhoneIcons.ts', 'run.ts'])
        cpSync(
          join(APP_DIR, 'scripts/mobile', script),
          join(app, 'scripts/mobile', script),
        )
      const tauri = join(app, 'tauri')
      cpSync(join(TAURI_DIR, 'icons'), join(tauri, 'icons'), {
        recursive: true,
      })
      const appIconSet = join(tauri, PHONE_PROJECTS[0].project)
      const res = join(tauri, PHONE_PROJECTS[1].project)
      for (const icon of filesIn(join(tauri, 'icons/ios')))
        writeTemplateFile(join(appIconSet, icon))
      writeTemplateFile(join(appIconSet, 'Contents.json'), '{"images":[]}')
      writeTemplateFile(join(res, 'mipmap-mdpi/ic_launcher.png'))
      writeTemplateFile(join(res, 'values/strings.xml'), '<resources/>')

      execFileSync('bun', [join(app, 'scripts/mobile/copyPhoneIcons.ts')], {
        stdio: 'pipe',
        timeout: 30_000,
      })

      for (const { icons, project } of PHONE_PROJECTS) {
        const rendered = filesIn(join(tauri, icons))
        expect(rendered.length, icons).toBeGreaterThan(0)
        for (const file of rendered)
          expect(
            readFileSync(join(tauri, project, file)).equals(
              readFileSync(join(tauri, icons, file)),
            ),
            `${project}/${file}`,
          ).toBe(true)
      }
      expect(
        readFileSync(join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), 'utf8'),
      ).toContain('@mipmap/ic_launcher_background')
      expect(readFileSync(join(appIconSet, 'Contents.json'), 'utf8')).toBe(
        '{"images":[]}',
      )
      expect(readFileSync(join(res, 'values/strings.xml'), 'utf8')).toBe(
        '<resources/>',
      )
    } finally {
      removeTempDir(app)
    }
  })

  await test.step('the iOS icons carry no alpha channel, which App Store Connect refuses', () => {
    const icons = join(TAURI_DIR, 'icons/ios')
    // A PNG's colour type is byte 25 of its header: 2 is RGB, 6 is RGBA.
    for (const icon of filesIn(icons))
      expect(readFileSync(join(icons, icon))[25], icon).toBe(2)
  })

  await test.step('every phone dev and build copies the icons first', () => {
    for (const config of ['tauri.ios.conf.json', 'tauri.android.conf.json']) {
      const { build } = readJson(config)
      expect(build.beforeDevCommand, config).toEqual({
        script: COPY_STEP,
        wait: true,
      })
      expect(build.beforeBuildCommand, config).toMatch(
        new RegExp(`^${COPY_STEP} && `),
      )
    }
  })

  await test.step('the phone apps are named Church Hub, the iOS files keep church-hub', () => {
    expect(readFileSync(join(TAURI_DIR, 'Info.ios.plist'), 'utf8')).toMatch(
      /<key>CFBundleDisplayName<\/key>\s*<string>Church Hub<\/string>/,
    )
    expect(readJson('tauri.android.conf.json').productName).toBe('Church Hub')
    // On iOS productName names the .app, the .ipa and the Xcode project.
    expect(readJson('tauri.ios.conf.json').productName).toBe('church-hub')
  })
})
