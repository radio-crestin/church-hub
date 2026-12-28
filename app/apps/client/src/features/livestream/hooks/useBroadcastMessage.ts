import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { generateBroadcastMessage } from '../service'

/** The message that shares the livestream at `url`, and copying it. */
export function useBroadcastMessage(url: string) {
  const [copied, setCopied] = useState(false)
  const { data: message } = useQuery({
    queryKey: ['livestream', 'message', url],
    queryFn: () => generateBroadcastMessage(url),
  })

  const copyMessage = async () => {
    await navigator.clipboard.writeText(
      message ?? (await generateBroadcastMessage(url)),
    )
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return { message, copyMessage, copied }
}
