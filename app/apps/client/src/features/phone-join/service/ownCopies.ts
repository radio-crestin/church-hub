import type { ChurchBinding } from '~/features/public-app/service/churchBinding'

/** The churches this phone opened by itself, one entry a device (a church's account). */
const STORAGE_KEY = 'church-hub-own-copies'

interface OwnCopy {
  churchId: string
  deviceId: string | undefined
  /** Whether something changed on it may not have been sent to the church yet. */
  unsent: boolean
}

const copies = (): OwnCopy[] =>
  JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')

const keepCopies = (kept: OwnCopy[]) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify(kept))

const copyOf = ({ churchId, deviceId }: ChurchBinding) =>
  copies().find(
    (copy) => copy.churchId === churchId && copy.deviceId === deviceId,
  )

/** Whether this phone ran the church by itself before: it opens without internet. */
export const hasOwnCopy = (church: ChurchBinding): boolean =>
  copyOf(church) !== undefined

/** Whether the phone's own copy may hold changes the church hasn't got. */
export const hasUnsent = (church: ChurchBinding): boolean =>
  copyOf(church)?.unsent ?? false

export function keepOwnCopy(
  { churchId, deviceId }: ChurchBinding,
  unsent: boolean,
): void {
  const others = copies().filter(
    (copy) => copy.churchId !== churchId || copy.deviceId !== deviceId,
  )
  keepCopies([...others, { churchId, deviceId, unsent }])
}

/** The phone left the church: its copies go with its database. */
export function forgetOwnCopies(churchId: string): void {
  keepCopies(copies().filter((copy) => copy.churchId !== churchId))
}
