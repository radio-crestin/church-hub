import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { localIdQueryKey } from './useLocalId'
import type { LinkedKind } from '../service/findLocalId'
import { isSyncUuid } from '../utils/isSyncUuid'
import { keepsAddresses } from '../utils/keepsAddresses'

/**
 * Puts the item's uuid in the address in place of this database's id
 * (`/songs/12` → `/songs/<uuid>`), so the address anyone copies opens the
 * same item on every device. The lookup is known already, so the page
 * stays as it is. Only where addresses are the church's (keepsAddresses).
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
