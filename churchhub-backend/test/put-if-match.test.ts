import { describe, expect, test } from 'bun:test'
import { putIfMatch } from '../src/utils/putIfMatch'

/** A store holding one object with ETag "abc", matching the form `accepts`. */
function store(accepts: 'quoted' | 'bare') {
  const sent: string[] = []
  const current = accepts === 'quoted' ? '"abc"' : 'abc'
  const put = async (ifMatch: string) => {
    sent.push(ifMatch)
    return new Response(null, { status: ifMatch === current ? 200 : 412 })
  }
  return { sent, put, currentEtag: async () => '"abc"' }
}

describe('putIfMatch', () => {
  test('sends the quoted ETag once to a store that matches it', async () => {
    const { sent, put, currentEtag } = store('quoted')
    const response = await putIfMatch('quoted-store', '"abc"', put, currentEtag)
    expect(response.status).toBe(200)
    expect(sent).toEqual(['"abc"'])
  })

  test('falls back to the bare ETag, then sends only that to the same store', async () => {
    const { sent, put, currentEtag } = store('bare')
    expect((await putIfMatch('bare-store', '"abc"', put, currentEtag)).status).toBe(200)
    expect((await putIfMatch('bare-store', '"abc"', put, currentEtag)).status).toBe(200)
    expect(sent).toEqual(['"abc"', 'abc', 'abc'])
  })

  test('keeps a real conflict refused, without a second write', async () => {
    const { sent, put } = store('bare')
    const response = await putIfMatch('conflict-store', '"old"', put, async () => '"abc"')
    expect(response.status).toBe(412)
    expect(sent).toEqual(['"old"'])
  })
})
