import { optionalName, readBody, timeOf } from './mixing-request'
import { MixingInputError, MixingNotFoundError } from '../service/mixing'
import { deleteLocator } from '../service/mixing/locators/deleteLocator'
import { listLocators } from '../service/mixing/locators/listLocators'
import { undeleteLocator } from '../service/mixing/locators/undeleteLocator'
import { upsertLocator } from '../service/mixing/locators/upsertLocator'

/** /api/mixing/locators: the flags marking moments of the service ("Sermon"). */
export async function answerMixingLocators(
  req: Request,
  url: URL,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  const back = /^POST \/api\/mixing\/locators\/(\d+)\/undelete$/.exec(route)
  if (back) {
    return Response.json(
      { data: undeleteLocator(Number(back[1])) },
      { status: 201 },
    )
  }
  const one = /^(PUT|DELETE) \/api\/mixing\/locators\/(\d+)$/.exec(route)
  if (one) {
    const id = Number(one[2])
    if (one[1] === 'DELETE') {
      if (!deleteLocator(id)) throw new MixingNotFoundError('No such locator')
      return Response.json({ data: { deleted: id } })
    }
    const body = await readBody(req)
    const name = optionalName(body)
    const at = timeOf(body.at, 'at')
    if (name === undefined && at === undefined) {
      throw new MixingInputError('Give a `name` or an `at`')
    }
    return Response.json({ data: upsertLocator({ id, name, at }) })
  }
  switch (route) {
    case 'GET /api/mixing/locators':
      return Response.json({ data: listLocators() })
    case 'POST /api/mixing/locators': {
      const body = await readBody(req)
      return Response.json(
        {
          data: upsertLocator({
            name: optionalName(body) ?? '',
            at: timeOf(body.at, 'at'),
          }),
        },
        { status: 201 },
      )
    }
    default:
      return null
  }
}
