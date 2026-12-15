import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { PART_SIZE } from '../src/backup/account/startUpload'
import { completeMultipartOnce } from '../src/backup/storage/completeMultipartOnce'
import { StoreRequestError } from '../src/utils/StoreRequestError'
import { BackupHarness } from './support/backupHarness'

const failed = (status: number, code = 'InternalError') =>
  new StoreRequestError('CompleteMultipartUpload', status, code)

/** A completion whose tries answer, in turn, as `outcomes` says (an error, or done). */
function completion(outcomes: (StoreRequestError | 'done')[], sizes: (number | null | Error)[]) {
  const calls = { attempts: 0, sizeChecks: 0 }
  return {
    calls,
    expectedSize: 100,
    attempt: async () => {
      const outcome = outcomes[calls.attempts++]
      if (outcome !== 'done') throw outcome
    },
    size: async () => {
      const size = sizes[calls.sizeChecks++]
      if (size instanceof Error) throw size
      return size ?? null
    },
  }
}

describe('completeMultipartOnce', () => {
  test('a completion that landed but whose answer was lost is success, sent once', async () => {
    const lost = completion([failed(503)], [100])
    await completeMultipartOnce(lost)
    expect(lost.calls.attempts).toBe(1)
  })

  test('a completion the store failed without finishing is tried again', async () => {
    const retried = completion([failed(503), 'done'], [null])
    await completeMultipartOnce(retried)
    expect(retried.calls.attempts).toBe(2)
  })

  test('NoSuchUpload after a failed try: the object at its size is success', async () => {
    const late = completion([failed(503), failed(404, 'NoSuchUpload')], [null, 100])
    await completeMultipartOnce(late)
    expect(late.calls.attempts).toBe(2)
  })

  test('NoSuchUpload after a failed try, with no object, stands', async () => {
    const gone = completion([failed(503), failed(404, 'NoSuchUpload')], [null, null])
    await expect(completeMultipartOnce(gone)).rejects.toThrow('404 NoSuchUpload')
  })

  test('NoSuchUpload on a first try is not second-guessed', async () => {
    const gone = completion([failed(404, 'NoSuchUpload')], [100])
    await expect(completeMultipartOnce(gone)).rejects.toThrow('404 NoSuchUpload')
    expect(gone.calls.sizeChecks).toBe(0)
  })

  test('an object of another size is not taken for the finished upload', async () => {
    const other = completion([failed(503), 'done'], [42])
    await completeMultipartOnce(other)
    expect(other.calls.attempts).toBe(2)
  })

  test('a refusal (4xx) is thrown at once', async () => {
    const refused = completion([failed(400, 'InvalidPart')], [])
    await expect(completeMultipartOnce(refused)).rejects.toThrow('400 InvalidPart')
    expect(refused.calls.attempts).toBe(1)
  })
})

describe('a backup whose completion answer is lost', () => {
  let harness: BackupHarness
  beforeEach(() => {
    harness = new BackupHarness()
    harness.install()
  })
  afterEach(() => harness.restore())

  test('is finished and listed, completed once', async () => {
    const { accessToken } = await harness.signIn({ sub: 'google-sub-ana', email: 'ana@example.com' })
    const user = new Uint8Array(PART_SIZE + 1000).fill(7)
    const isCompletion = (request: string) => /^POST \S+\?uploadId=/.test(request)
    harness.s3.loseAnswerTo = isCompletion

    const { backupId, done } = await harness.upload(accessToken, user)

    expect(done.status).toBe(200)
    expect(harness.s3.requests.filter(isCompletion)).toHaveLength(1)
    const listed = await harness.request('/backup/backups', {}, accessToken)
    const { backups } = (await listed.json()) as { backups: { id: string }[] }
    expect(backups.map((backup) => backup.id)).toEqual([backupId])
  })
})
