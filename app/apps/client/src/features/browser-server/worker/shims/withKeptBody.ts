import type { KeptBody } from '../../../../../../server/src/service/heavy-work/request-body/types'

/** `service/heavy-work/request-body/withKeptBody.ts` in the browser build: no files there. */
export async function withKeptBody<T>(
  req: Request,
  use: (body: KeptBody) => Promise<T>,
): Promise<T> {
  return use({ text: await req.text() })
}
