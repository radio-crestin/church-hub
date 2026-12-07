import { Hono } from 'hono'
import { curateSubmission } from '../library/curateSubmission'
import { describeSubmission } from '../library/describeSubmission'
import { listSubmissions } from '../library/listSubmissions'
import { parseCuration } from '../library/parseCuration'
import { parseFeatured } from '../library/parseFeatured'
import { readCuratedLibrary } from '../library/readCuratedLibrary'
import { readFeatured } from '../library/readFeatured'
import { searchLibrarySongs } from '../library/searchLibrarySongs'
import { writeFeatured } from '../library/writeFeatured'
import { readJsonBody } from '../sync/readJsonBody'
import { createSyncStore } from '../sync/state/createSyncStore'
import type { AdminEnv } from './AdminEnv'

const sourceIds = (sources: { sourceId: string }[]) => sources.map((s) => s.sourceId)

/**
 * The Church Hub Library's curation, in the admin panel (mounted under
 * /admin/api/library, behind its sign-in, CSRF and audit): review the
 * songs churches sent, approve, merge or reject them (the service
 * publishes the library itself), and edit the sources every app is
 * offered. Admins curate; LIBRARY_CURATORS still do it through
 * /sync/libraries/church-hub for released apps.
 */
const adminLibrary = new Hono<AdminEnv>()

/** GET …/submissions: the queue, oldest first, with slides and likely duplicates. */
adminLibrary.get('/submissions', async (c) => {
  const store = createSyncStore(c.env)
  const [submissions, { manifest }] = await Promise.all([
    listSubmissions(store.states),
    readCuratedLibrary(store.bucket),
  ])
  return c.json({
    submissions: await Promise.all(
      submissions.map((submission) => describeSubmission(submission, manifest))
    ),
  })
})

/** GET …/songs?q: library songs whose title holds q, to merge into. */
adminLibrary.get('/songs', async (c) => {
  const { manifest } = await readCuratedLibrary(createSyncStore(c.env).bucket)
  return c.json({ songs: searchLibrarySongs(manifest, c.req.query('q') ?? '') })
})

/** POST …/submissions/:id/decision { decision, librarySongId?, reason? }. */
adminLibrary.post('/submissions/:id/decision', async (c) => {
  const curation = parseCuration(await readJsonBody(c))
  const decided = await curateSubmission(
    createSyncStore(c.env),
    c.req.param('id'),
    curation,
    c.get('admin').email
  )
  c.set('audit', {
    before: { title: decided.title, churchName: decided.churchName },
    after: {
      decision: decided.decision,
      librarySongId: decided.librarySongId,
      reason: decided.reason,
    },
  })
  return c.json({
    id: decided.id,
    decision: decided.decision,
    librarySongId: decided.librarySongId,
  })
})

/** GET …/featured: the sources every app is offered, in order. */
adminLibrary.get('/featured', async (c) =>
  c.json({ sources: await readFeatured(createSyncStore(c.env).bucket) })
)

/** PUT …/featured { sources }: publish the list (each library published already). */
adminLibrary.put('/featured', async (c) => {
  const sources = parseFeatured(await readJsonBody(c))
  const { bucket } = createSyncStore(c.env)
  const before = await readFeatured(bucket)
  const featured = await writeFeatured(bucket, sources)
  c.set('audit', { before: sourceIds(before), after: sourceIds(featured.sources) })
  return c.json({ sources: featured.sources })
})

export default adminLibrary
