import { launchPrompt } from './launchPrompt'

/**
 * A Mix review's first message: the mix-review playbook, then what the
 * person asked to have reviewed, in their words (none: the agent asks).
 */
export function mixReviewPrompt(request: string | undefined): string {
  const run = launchPrompt({ id: 'mix-review', title: 'Review the mix' })
  return request
    ? `${run}\n\nWhat to review: ${request}`
    : `${run}\n\nAsk me first what to review.`
}
