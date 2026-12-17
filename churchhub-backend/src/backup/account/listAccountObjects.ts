import type { BackupBucket } from '../storage/createBackupBucket'
import { accountBackupsPrefix, accountBlobsPrefix } from './accountKeys'

/** Everything the account may have in the bucket, under its three prefixes. */
export async function listAccountObjects(bucket: BackupBucket, accountId: string) {
  return [
    ...(await bucket.list(`accounts/${accountId}/`)),
    ...(await bucket.list(accountBackupsPrefix(accountId))),
    ...(await bucket.list(accountBlobsPrefix(accountId))),
  ]
}
