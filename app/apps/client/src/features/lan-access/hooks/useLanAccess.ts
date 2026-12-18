import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { getLanAccess, turnOnLanAccess } from '../service/lanAccessApi'

export const LAN_ACCESS_KEY = ['lan-access']

/**
 * Whether the church network reaches this computer, and turning that on.
 * Read again when the window gets focus back: that is when the operating
 * system's question ("find devices on your local network") was answered,
 * or its settings changed.
 */
export function useLanAccess() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: LAN_ACCESS_KEY, queryFn: getLanAccess })
  const { refetch } = query
  useEffect(() => {
    const readAgain = () => void refetch()
    window.addEventListener('focus', readAgain)
    return () => window.removeEventListener('focus', readAgain)
  }, [refetch])
  const turnOn = useMutation({
    mutationFn: turnOnLanAccess,
    onSuccess: (data) => queryClient.setQueryData(LAN_ACCESS_KEY, data),
  })
  return {
    lanAccess: query.data,
    isPending: query.isPending,
    turnOn: () => turnOn.mutateAsync(),
    isTurningOn: turnOn.isPending,
  }
}
