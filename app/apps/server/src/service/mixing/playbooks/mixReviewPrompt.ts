import { launchPrompt } from './launchPrompt'

/**
 * A Mix review's first message: the mix-review playbook, how its changes are
 * made (by the agent, or proposed when the person approves each one), then
 * what the person asked to have reviewed, in their words (none: the agent asks).
 */
export function mixReviewPrompt(
  request: string | undefined,
  approveEach: boolean,
): string {
  const run = launchPrompt({ id: 'mix-review', title: 'Review the mix' })
  const how = approveEach
    ? 'I approve each change: propose them with proposal_save, you can’t change any mixer.'
    : 'Make the changes yourself, one at a time; I can undo each one in Changes.'
  const what = request
    ? `What to review: ${request}`
    : 'Ask me first what to review.'
  return `${run}\n\n${how}\n\n${what}`
}
