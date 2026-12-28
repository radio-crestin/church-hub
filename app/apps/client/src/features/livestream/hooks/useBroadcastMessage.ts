import { useQuery } from '@tanstack/react-query'

import { generateBroadcastMessage } from '../service'

/** The message that shares the livestream at `url`, and copying it. */
export function useBroadcastMessage(url: string) {
  const { data: message } = useQuery({
    queryKey: ['livestream', 'message', url],
    queryFn: () => generateBroadcastMessage(url),
  })

  const copyMessage = async () =>
    navigator.clipboard.writeText(
      message ?? (await generateBroadcastMessage(url)),
    )

  return { message, copyMessage }
}
