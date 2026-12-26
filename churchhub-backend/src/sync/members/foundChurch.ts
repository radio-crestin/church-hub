import { deviceAccount } from '../deviceAccount'
import { setChurchProfile } from '../../churchProfile/setChurchProfile'
import type { ChurchProfileInput } from '../../churchProfile/ChurchProfile'
import { addDevice } from '../addDevice'
import { commitChanges } from '../commitChanges'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import { listOwnerMarkers } from '../owner/ownerIndex'
import { deviceReadUrl } from '../read/deviceReadUrl'
import { registerChurch } from '../registerChurch'
import type { SyncStore } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'
import { SyncError } from '../SyncError'
import { deviceName, type MemberDevice } from './openMemberDevice'

/** A Google account founds at most this many churches on the web. */
export const MAX_OWNED_CHURCHES = 10

/** The founder as the app keeps a user (LibraryUser): the church's super admin, signed in with this account. */
function founderUser(name: string, email: string) {
  const uuid = crypto.randomUUID()
  const now = Math.floor(Date.now() / 1000)
  return {
    uuid,
    data: {
      uuid,
      name,
      isActive: 1,
      isSuperAdmin: 1,
      roleUuid: null,
      email,
      permissions: [],
      createdAt: now,
      updatedAt: now,
    },
  }
}

/**
 * A church founded on the web app, as a PC's Church Hub Cloud sign-in
 * makes one: registered owned by the signed-in account (a PC adopts it
 * later by recovering it with the same account), named (its page address),
 * with the founder as its super admin user (their email on it, so the web
 * sign-in finds it), and a device for this browser as that user. The
 * church server's own token is never handed out: no PC holds it until one
 * recovers the church. `base`: publicBaseUrl.
 */
export async function foundChurch(
  store: SyncStore,
  account: OwnerIdentity,
  input: { profile: ChurchProfileInput; userName: string },
  compactAfter: number,
  base: string
): Promise<MemberDevice & { slug: string }> {
  if ((await listOwnerMarkers(store, account.email)).length >= MAX_OWNED_CHURCHES) {
    throw new SyncError(409, 'too_many_churches', 'This account owns as many churches as it may')
  }
  const { churchId, deviceId: serverId } = await registerChurch(store, input.profile.name, account)
  const { slug } = await setChurchProfile(store, churchId, account, input.profile)
  const founder = founderUser(input.userName, account.email)
  const registered = await readChurch(store, churchId)
  if (!registered) throw new SyncError(404, 'not_found', 'No such church')
  await commitChanges(
    store,
    { churchId, deviceId: serverId, isServer: true, userId: null },
    [{ type: 'user', uuid: founder.uuid, op: 'upsert', baseVersion: 0, author: null, data: founder.data }],
    compactAfter,
    registered
  )
  const { deviceId, token, state } = await addDevice(store, churchId, {
    userId: founder.uuid,
    name: deviceName('member', account.email),
  })
  return {
    churchId,
    deviceId,
    token,
    readUrl: await deviceReadUrl(store, state, { deviceId, isServer: false }, base),
    userId: founder.uuid,
    userName: input.userName,
    access: 'member',
    expiresAt: null,
    account: deviceAccount(state, founder.uuid),
    slug,
  }
}
