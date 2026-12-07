import { expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { APP_ROUTE_SEGMENTS } from '../../app/apps/client/src/features/public-app/service/appRouteSegments'
import { RESERVED_SLUGS } from '../src/churchProfile/reservedSlugs'

/**
 * The web app runs a church under its address (`/<slug>/songs/…`), so no
 * church may take a slug that is one of the app's routes (`song-key`,
 * `custom-page`…), and the web app must know every route to tell it from
 * a church. A route added to the app without both lists fails here. Run
 * with `bun test` from churchhub-backend/.
 */
const ROUTES = join(import.meta.dir, '../../app/apps/client/src/routes')

/** The first path segment of each route file or folder (layouts and params skipped). */
const routeSegments = () =>
  readdirSync(ROUTES)
    .filter((name) => !name.startsWith('__') && !name.startsWith('(') && !name.startsWith('$'))
    .map((name) => name.replace(/\.tsx?$/, '').split('.')[0])
    .filter((segment) => segment !== 'index')

test('every route of the app is reserved as a slug and known to the web app', () => {
  const segments = routeSegments()
  expect(segments.length).toBeGreaterThan(10)
  for (const segment of segments) {
    expect(RESERVED_SLUGS.has(segment), `reserve ${segment} in reservedSlugs.ts`).toBe(true)
    expect(APP_ROUTE_SEGMENTS.has(segment), `add ${segment} to appRouteSegments.ts`).toBe(true)
  }
  for (const segment of APP_ROUTE_SEGMENTS) {
    expect(RESERVED_SLUGS.has(segment), `reserve ${segment} in reservedSlugs.ts`).toBe(true)
  }
})
