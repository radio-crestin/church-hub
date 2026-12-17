import { devices, expect, test } from '@playwright/test'

import { isAppLinkPath } from '../src/features/app-banner/appLinkPaths'
import { smartAppBannerContent } from '../src/features/app-banner/smartAppBanner'
import { storeOfDevice } from '../src/features/app-banner/storeOfDevice'

/**
 * What the web app's "Open in the app" offer decides (features/app-banner),
 * beyond what a browser shows (web-app-open-in-app.spec.ts): the Smart App
 * Banner with an App Store id, the app itself, iPads, and the paths the
 * store app opens.
 */

const ANDROID = devices['Pixel 7'].userAgent
const IPHONE = devices['iPhone 15'].userAgent
const MAC = devices['Desktop Safari'].userAgent
const WINDOWS = devices['Desktop Chrome'].userAgent

test('the app banner offers the right store, opens the page it is on in the app, and only the web app’s pages', async () => {
  await test.step('the Smart App Banner opens the page it is on in the app, once the app has an App Store id', async () => {
    const page = 'https://hub.radiocrestin.ro/grace-church/song/abc?v=1,2#t'
    expect(smartAppBannerContent('', page)).toBeNull()
    expect(smartAppBannerContent('6846588018', page)).toBe(
      'app-id=6846588018, app-argument=https://hub.radiocrestin.ro/grace-church/song/abc?v=1%2C2#t',
    )
  })

  await test.step('phones and tablets get their store, computers and the app itself none', async () => {
    const store = (userAgent: string, maxTouchPoints = 5, insideApp = false) =>
      storeOfDevice({ userAgent, maxTouchPoints, insideApp })
    expect(store(ANDROID)).toBe('playStore')
    expect(store(IPHONE)).toBe('appStore')
    // An iPad's Safari asks for computer pages: a Mac with a touch screen.
    expect(store(MAC, 5)).toBe('appStore')
    expect(store(MAC, 0)).toBeNull()
    expect(store(WINDOWS, 0)).toBeNull()
    expect(store(ANDROID, 5, true)).toBeNull()
    expect(store(IPHONE, 5, true)).toBeNull()
  })

  await test.step('the store app opens the web app’s pages it has and invites, not the landing’s, the backend’s or the demo', async () => {
    for (const path of [
      '/grace-church',
      '/grace-church/songs',
      '/grace-church/join',
      '/join',
      '/grace-church/screen/abc',
      '/grace-church/watch',
      '/english-church',
      '/joyful-church',
      '/song/0123456789abcdef0123456789abcdef',
      '/songs',
    ]) {
      expect(isAppLinkPath(path), path).toBe(true)
    }
    for (const path of [
      '/',
      '/en',
      '/en/',
      '/landing/pricing',
      '/api/health',
      '/cdn/churches/x/head.json',
      '/demo',
      '/demo/screen',
      '/login',
      // A church's shared songs and the super admin's panel: web-only.
      '/grace-church/s/abc',
      '/admin',
      '/admin/churches',
    ]) {
      expect(isAppLinkPath(path), path).toBe(false)
    }
  })
})
