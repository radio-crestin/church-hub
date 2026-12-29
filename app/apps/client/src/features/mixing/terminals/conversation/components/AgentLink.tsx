import type { ReactNode } from 'react'

import { agentAddress } from '../../utils/agentAddress'

interface AgentLinkProps {
  href: string | undefined
  children?: ReactNode
}

/** A link in an agent's words: opened outside, or, where it leads to no page (a file), its text and target. */
export function AgentLink({ href = '', children }: AgentLinkProps) {
  const address = agentAddress(href)
  if (address) {
    return (
      <a
        href={address}
        target="_blank"
        rel="noreferrer noopener"
        className="text-primary underline underline-offset-2"
      >
        {children}
      </a>
    )
  }
  const target = readable(href)
  return (
    <span>
      {children}
      {target && target !== children && (
        <span className="break-all text-fg-hint"> ({target})</span>
      )}
    </span>
  )
}

/** The target as the agent wrote it (`My%20Mix.wav` → `My Mix.wav`). */
function readable(href: string): string {
  try {
    return decodeURI(href)
  } catch {
    // A lone % in a file's name is no escape: shown as it is.
    return href
  }
}
