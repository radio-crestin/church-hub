import { createLogger } from '../../../../utils/logger'
import { toErrorMessage } from '../../../../utils/toErrorMessage'
import { allowReadsFrom, type S3Storage } from '../../../s3-storage'
import { getPublicAppUrl } from '../../../sync/cloud/getPublicAppUrl'

const logger = createLogger('hls-upload')

/** The site whose watch pages play the videos. */
export const hubOrigin = () => new URL(getPublicAppUrl()).origin

/**
 * Lets the hub's watch pages play from the church's bucket. Keys that may
 * not change the bucket's rules only cost a warning: the rule may be there
 * already, and the storage test tells whether it is.
 */
export async function openStorageToHub(storage: S3Storage): Promise<void> {
  try {
    await allowReadsFrom(storage, hubOrigin())
  } catch (error) {
    logger.warning(`The hub may not be let in: ${toErrorMessage(error)}`)
  }
}
