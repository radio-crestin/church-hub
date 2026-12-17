import type { Page } from '@playwright/test'

const CLOUD_OWNER_EMAIL = 'owner@example.com'
/** Where the mocked sign-in sends the browser; never reached for real. */
const FAKE_GOOGLE_URL =
  'https://accounts.google.com/o/oauth2/v2/auth?e2e=church-hub-cloud'

/** Cloud sync on this PC: off, an owned church, or a guest church. */
export type FakeCloudSync = 'off' | 'owned' | 'guest'

/** The church's name and page address, once named. */
export interface FakeChurchProfile {
  name: string
  city: string
  country: string
  slug: string
  pageUrl: string
}

export interface FakeCloudState {
  sync: FakeCloudSync
  backupOn: boolean
  /** The church's profile in the sync status; null before it is named. */
  profile: FakeChurchProfile | null
  /** The bodies the sign-in endpoint got, in order. */
  signInBodies: unknown[]
  /** The bodies the church's profile was saved with, in order. */
  profileBodies: unknown[]
  signOuts: number
  disconnects: number
}

function syncStatus({ sync, profile }: FakeCloudState) {
  const on = sync !== 'off'
  return {
    enabled: on,
    transport: 'cloud',
    cloud: on
      ? {
          churchId: 'e2eCloudChurch',
          serviceUrl: 'https://sync.example.com',
          seq: 0,
          ownerEmail: sync === 'owned' ? CLOUD_OWNER_EMAIL : null,
          serverConflict: null,
          profile,
        }
      : null,
    // Signed in from this app, as the onboarding's sign-in does.
    ownerSession:
      sync === 'owned'
        ? {
            email: CLOUD_OWNER_EMAIL,
            expiresAt: Date.now() + 3_600_000,
            yours: true,
          }
        : null,
    connected: on,
    accountEmail: null,
    pollIntervalMinutes: 5,
    lastSyncAt: null,
    lastError: null,
    pendingCount: 0,
    unseenUpdatesCount: 0,
  }
}

function backupStatus(on: boolean) {
  return {
    available: true,
    signedIn: on,
    email: on ? CLOUD_OWNER_EMAIL : null,
    autoBackupEnabled: false,
    intervalHours: 24,
    lastBackupAt: null,
  }
}

const NO_BACKUPS = {
  backups: [],
  usage: {
    usedBytes: 0,
    quotaBytes: 2 * 1024 ** 3,
    maxBackupBytes: 512 * 1024 ** 2,
    retentionDays: 30,
    uploadsPerDay: 10,
  },
}

/**
 * Stands in for Church Hub Cloud on this page: the sync and cloud backup
 * status follow the returned state, which the test changes (as the browser
 * sign-in would); the sign-in endpoint answers `signIn`; signing out and
 * turning sync off change the state as the server would.
 */
export async function fakeChurchHubCloud(
  page: Page,
  signIn: { status: number; body: unknown } = {
    status: 200,
    body: { data: { authUrl: FAKE_GOOGLE_URL } },
  },
): Promise<FakeCloudState> {
  const state: FakeCloudState = {
    sync: 'off',
    backupOn: false,
    profile: null,
    signInBodies: [],
    profileBodies: [],
    signOuts: 0,
    disconnects: 0,
  }
  await page.route('**/api/sync/status', (route) =>
    route.fulfill({ json: { data: syncStatus(state) } }),
  )
  await page.route('**/api/backup/cloud/status', (route) =>
    route.fulfill({ json: { data: backupStatus(state.backupOn) } }),
  )
  await page.route('**/api/backup/cloud/backups', (route) =>
    route.fulfill({ json: { data: NO_BACKUPS } }),
  )
  await page.route('**/api/sync/cloud/owner/churches', (route) =>
    route.fulfill({
      json: { data: { email: CLOUD_OWNER_EMAIL, churches: [] } },
    }),
  )
  // The sign-in asks first whether the backend answers: this one does.
  await page.route('**/api/backend/check?*', (route) =>
    route.fulfill({ json: { data: { answers: true } } }),
  )
  await page.route('**/api/sync/cloud/owner/sign-in', (route) => {
    state.signInBodies.push(route.request().postDataJSON())
    return route.fulfill({ status: signIn.status, json: signIn.body })
  })
  // Naming the church, as its signed-in owner: its slug from name and city.
  await page.route('**/api/sync/cloud/profile', (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    const body = route.request().postDataJSON() as {
      name: string
      city: string
      country: string
    }
    state.profileBodies.push(body)
    const slug = `${body.name} ${body.city}`
      .toLowerCase()
      .replace(/^biserica /, '')
      .replace(/[^a-z0-9]+/g, '-')
    state.profile = {
      ...body,
      slug,
      pageUrl: `https://web.example.com/${slug}`,
    }
    return route.fulfill({ json: { data: state.profile } })
  })
  await page.route('**/api/sync/cloud/sign-out', (route) => {
    state.signOuts += 1
    state.backupOn = false
    // A guest church, which no Google account opened, keeps syncing.
    if (state.sync === 'owned') state.sync = 'off'
    return route.fulfill({ json: { data: { signedOut: true } } })
  })
  await page.route('**/api/sync/cloud', (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    state.disconnects += 1
    state.sync = 'off'
    return route.fulfill({ json: { data: {} } })
  })
  await page
    .context()
    .route('https://accounts.google.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>Google</p>' }),
    )
  return state
}
