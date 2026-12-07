import { Star } from 'lucide-react'

import { GitHubMark } from './GitHubMark'
import { usePage } from './PageContext'
import { GITHUB_URL } from '../site'

/**
 * The repository, from the header: GitHub's mark, then its star count once
 * GitHub answers (src/client/stars.ts); until then, and without it, the mark alone.
 */
export function GitHubButton() {
  const { nav } = usePage().strings
  return (
    <a href={GITHUB_URL} className="nav-github focus-ring">
      <GitHubMark size={16} />
      <span className="sr-only">{nav.github}</span>
      <span className="nav-github-stars" data-stars hidden>
        <Star size={12} strokeWidth={2} aria-hidden="true" />
        <span aria-hidden="true" data-stars-count />
        <span className="sr-only" data-stars-label />
      </span>
    </a>
  )
}
