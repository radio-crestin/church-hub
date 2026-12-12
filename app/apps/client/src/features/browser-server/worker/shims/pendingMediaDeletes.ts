/**
 * `service/cloud-media/pendingMediaDeletes.ts` in the browser build: the
 * browser deletes straight from the church's storage (it is online to run
 * at all), so nothing waits.
 */
export async function readPendingMediaDeletes(): Promise<string[]> {
  return []
}

export async function addPendingMediaDelete(_id: string): Promise<void> {}

export async function removePendingMediaDelete(_id: string): Promise<void> {}
