import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { isWebApp } from '~/config'
import { pageChurch } from '~/features/public-app/service/pageChurch'
import { localIdQueryKey } from './useLocalId'
import type { LinkedKind } from '../service/findLocalId'
import { isSyncUuid } from '../utils/isSyncUuid'

const keepsAddresses = () => isWebApp || pageChurch() !== null

/**
 * Puts the item's uuid in the address in place of this database's id
 * (`/songs/12` → `/songs/<uuid>`), so the address anyone copies opens the
 * same item on every device. The lookup is known already, so the page
 * stays as it is. On the web app and a joined phone, whose page stays the
 * same as they move between the church computer and their own copy; a
 * computer's addresses are its own.
 */
export function useAddressByUuid(
  kind: LinkedKind,
  param: string,
  item: { id: number; uuid: string } | null | undefined,
  replaceParam: (uuid: string) => void,
): void {
  const queryClient = useQueryClient()
  const id = item?.id
  const uuid = item?.uuid
  useEffect(() => {
    if (!keepsAddresses() || !id || !uuid) return
    if (isSyncUuid(param) || String(id) !== param) return
    queryClient.setQueryData(localIdQueryKey(kind, uuid), id)
    replaceParam(uuid)
  }, [kind, param, id, uuid, queryClient, replaceParam])
}
