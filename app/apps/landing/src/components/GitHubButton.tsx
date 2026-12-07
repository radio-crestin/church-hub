import { Star } from 'lucide-react'

import { GitHubMark } from './GitHubMark'
import { usePage } from './PageContext'
import { GITHUB_URL } from '../site'

interface GitHubButtonProps {
  /** Large beside the hero's download; compact in the header. */
  size?: 'large' | 'compact'
}

/**
 * The repository, one click away. Its star count appears once GitHub
 * answers (src/client/stars.ts); until then, and without it, it is a plain link.
 */
export function GitHubButton({ size = 'compact' }: GitHubButtonProps) {
  const { nav } = usePage().strings
  const large = size === 'large'
  return (
    <a
      href={GITHUB_URL}
      className={`github-button focus-ring ${large ? 'github-button-large' : ''}`}
    >
      <GitHubMark size={large ? 20 : 16} />
      <span className={large ? '' : 'max-sm:sr-only'}>{nav.github}</span>
      <span className="github-stars" data-stars hidden>
        <Star size={large ? 14 : 12} strokeWidth={2} aria-hidden="true" />
        <span aria-hidden="true" className="tabular-nums" data-stars-count />
        <span className="sr-only" data-stars-label />
      </span>
    </a>
  )
}
