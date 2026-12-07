import type { ErrorHandler, NotFoundHandler } from 'hono'

/** What any unknown path answers, on the Worker and on Node. */
export const notFound: NotFoundHandler = (c) => c.json({ error: 'Not found' }, 404)

/** An error no route handled: logged, and a generic 500. */
export const onError: ErrorHandler = (err, c) => {
  console.error('Unhandled error:', err)
  return c.json({ error: 'Internal server error' }, 500)
}
