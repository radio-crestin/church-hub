import { CLIENT_DIR, REPO_ROOT } from './repoPaths'
import { SYNC_URL_IN_BUILD } from '../../e2e/helpers/sync-url-in-build'

/** A build the e2e specs serve, made once and shared by every worker and run of this checkout. */
export interface E2eBuild {
  /** Where `bun <args>` runs, and where it writes. */
  cwd: string
  outDir: string
  args: string[]
  env: Record<string, string>
  /** Repo paths it is made of (files or folders). */
  inputs: string[]
}

/**
 * The client's own sources, the server code its in-browser server bundles,
 * the landing's installer texts, the app's version and the backgrounds it
 * ships, the shared packages.
 */
const CLIENT_INPUTS = [
  'app/apps/client',
  'app/apps/server/src',
  'app/apps/landing',
  'app/tauri/tauri.conf.json',
  'app/tauri/resources',
  'app/packages',
  'app/package.json',
  'app/bun.lock',
]

/** The releases the landing page's build bakes in: no call to the hub from a test. */
export const LANDING_RELEASES_FILE = `${CLIENT_DIR}e2e/fixtures/landing-releases.json`
/** What it bakes in when the hub's list can't be read. */
const LANDING_NO_RELEASES_FILE = `${CLIENT_DIR}e2e/fixtures/landing-no-releases.json`

const builtFor = (name: string) => `${CLIENT_DIR}dist-e2e/${name}`

/** The landing page (landing-page.ts), with the releases saved in a file. */
const landingBuild = (name: string, releasesFile: string): E2eBuild => ({
  cwd: `${CLIENT_DIR}../landing`,
  outDir: builtFor(name),
  args: ['run', 'build'],
  env: { LANDING_OUT_DIR: builtFor(name), LANDING_RELEASES_FILE: releasesFile },
  inputs: [releasesFile.slice(REPO_ROOT.length), ...CLIENT_INPUTS],
})

export const E2E_BUILDS = {
  /** The desktop app's client, which every test server serves. */
  client: {
    cwd: CLIENT_DIR,
    outDir: `${CLIENT_DIR}dist`,
    args: ['run', 'build'],
    env: {},
    inputs: CLIENT_INPUTS,
  },
  /** The public web app (public-app.ts); the manifest maps its chunks to their sources. */
  public: {
    cwd: CLIENT_DIR,
    outDir: builtFor('public'),
    args: ['run', 'build:public', '--outDir', builtFor('public'), '--manifest'],
    env: { VITE_SYNC_SERVICE_URL: SYNC_URL_IN_BUILD },
    inputs: CLIENT_INPUTS,
  },
  /** The phone app (phone-app.ts), with the backend it ships with, whatever the shell sets. */
  phone: {
    cwd: CLIENT_DIR,
    outDir: builtFor('phone'),
    args: ['run', 'build:phone', '--outDir', builtFor('phone')],
    env: { VITE_SYNC_SERVICE_URL: '' },
    inputs: CLIENT_INPUTS,
  },
  landing: landingBuild('landing', LANDING_RELEASES_FILE),
  'landing-no-releases': landingBuild(
    'landing-no-releases',
    LANDING_NO_RELEASES_FILE,
  ),
} satisfies Record<string, E2eBuild>

export type E2eBuildName = keyof typeof E2E_BUILDS
