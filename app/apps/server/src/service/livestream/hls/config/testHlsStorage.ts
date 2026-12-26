import { getHlsConfig } from './getHlsConfig'
import { hubOrigin, openStorageToHub } from './openStorageToHub'
import { createLogger } from '../../../../utils/logger'
import { toErrorMessage } from '../../../../utils/toErrorMessage'
import {
  type PublicReads,
  resolveS3Storage,
  type S3StorageInput,
  testS3Storage,
} from '../../../s3-storage'
import { secretPlaces } from '../../../secret-store'

const logger = createLogger('hls-upload')

/**
 * Tries the bucket a settings form describes (the saved secret stands in
 * for an empty one, for the same endpoint only): a tiny object written and
 * deleted, and whether the hub's watch pages can play from it
 * (`watchPage`, for the site `hubOrigin`; `publicAddress` is the right one
 * when the form's isn't). Throws when the form itself is wrong; a refusing
 * bucket is a result, with its answer.
 */
export async function testHlsStorage(input: S3StorageInput): Promise<{
  success: boolean
  watchPage?: PublicReads
  publicAddress?: string
  hubOrigin?: string
  error?: string
}> {
  const storage = resolveS3Storage(
    input,
    getHlsConfig(),
    secretPlaces.hlsSecretAccessKey,
  )
  const origin = hubOrigin()
  try {
    const { reads, publicAddress } = await testS3Storage(storage, {
      origin,
      allow: () => openStorageToHub(storage),
    })
    return {
      success: true,
      watchPage: reads,
      publicAddress,
      hubOrigin: origin,
    }
  } catch (error) {
    logger.warning(`Connection test failed: ${error}`)
    return { success: false, error: toErrorMessage(error) }
  }
}
