import type { ChurchBinding } from '~/features/public-app/service/churchBinding'

/** The churches this phone opened by itself, one entry a device (a church's account). */
const STORAGE_KEY = 'church-hub-own-copies'

interface OwnCopy {
  churchId: string
  deviceId: string | undefined
}

const copies = (): OwnCopy[] =>
  JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')

const keepCopies = (kept: OwnCopy[]) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify(kept))

const isCopyOf =
  ({ churchId, deviceId }: ChurchBinding) =>
  (copy: OwnCopy) =>
    copy.churchId === churchId && copy.deviceId === deviceId

/** Whether this phone ran the church by itself before: it opens without internet. */
export const hasOwnCopy = (church: ChurchBinding): boolean =>
  copies().some(isCopyOf(church))

export function keepOwnCopy(church: ChurchBinding): void {
  if (hasOwnCopy(church)) return
  const { churchId, deviceId } = church
  keepCopies([...copies(), { churchId, deviceId }])
}

/** The phone left the church: its copies go with its database. */
export function forgetOwnCopies(churchId: string): void {
  keepCopies(copies().filter((copy) => copy.churchId !== churchId))
}
