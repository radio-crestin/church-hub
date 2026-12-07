import { Github } from 'lucide-react'

/** GitHub's mark, in the page's line-icon style. */
export function GitHubMark({ size = 16 }: { size?: number }) {
  return <Github size={size} strokeWidth={1.5} aria-hidden="true" />
}
