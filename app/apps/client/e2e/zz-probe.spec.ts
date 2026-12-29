import { mkdirSync, writeFileSync } from 'node:fs'
import { type Page, test } from '@playwright/test'

const OUT = `${process.env.PROBE_OUT}`
/** Frames of the phone, 12 a second, until stopped. */
function film(app: Page, name: string) {
  mkdirSync(`${OUT}/${name}`, { recursive: true })
  let on = true
  let n = 0
  const started = Date.now()
  const times: number[] = []
  const done = (async () => {
    while (on) {
      const shot = await app.screenshot({ type: 'jpeg', quality: 92 })
      times.push((Date.now() - started) / 1000)
      writeFileSync(`${OUT}/${name}/${String(n++).padStart(4, '0')}.jpg`, shot)
    }
  })()
  return async () => {
    on = false
    await done
    const lines = times.map((t, i) => `file '${String(i).padStart(4, '0')}.jpg'\nduration ${((times[i + 1] ?? t + 0.1) - t).toFixed(3)}`)
    writeFileSync(`${OUT}/${name}/list.txt`, `${lines.join('\n')}\n`)
  }
}
for (const name of ['before', 'after']) {
  test(`film ${name}`, async ({ browser, page }) => {
    // What the camera sees, played by a picture: a code on a computer's screen.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/settings/phones')
    await page.getByTestId('pairing-qr').waitFor()
    const qr = (await page.getByTestId('pairing-qr').screenshot()).toString('base64')
    const phone = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2.5,
      locale: 'en-US',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    })
    const app = await phone.newPage()
    await app.addInitScript(
      ({ old, qr }) => {
        Object.assign(window, {
          __TAURI_INTERNALS__: {
            metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
            transformCallback: () => 0,
            unregisterCallback: () => undefined,
            convertFileSrc: (path: string) => path,
            invoke: async (command: string) => {
              if (command.endsWith('_permissions')) return { camera: 'granted' }
              if (command.endsWith('|scan')) return new Promise(() => {})
              return null
            },
          },
        })
        addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style')
          style.textContent = `html.camera-live{background:radial-gradient(circle at 50% 48%, #7a7468 0, #4a463f 45%, #2b2824 100%)!important}
            html.camera-live::before{content:'';position:fixed;left:50%;top:47%;width:170px;height:170px;transform:translate(-50%,-50%) rotate(-4deg);background:#fff url(data:image/png;base64,${qr}) center/88% no-repeat;border-radius:6px;box-shadow:0 0 0 16px #1b1c1f,0 20px 50px #000}
            ${old ? 'html.camera-live [data-camera-screen]{visibility:hidden!important}' : ''}`
          document.head.append(style)
        })
      },
      { old: name === 'before', qr },
    )
    await app.goto('/')
    const connect = app.getByTestId('phone-start-connect')
    await connect.waitFor()
    await app.waitForTimeout(1200)
    const stop = film(app, name)
    await app.waitForTimeout(1500)
    await connect.click()
    await app.waitForTimeout(4500)
    if (name === 'after') {
      await app.getByTestId('pairing-camera-type').click()
      await app.waitForTimeout(3000)
    } else await app.waitForTimeout(1500)
    await stop()
    await phone.close()
  })
}
