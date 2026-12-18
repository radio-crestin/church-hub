/**
 * What a person pastes into their agent to run a playbook: follow it through
 * the playbook tools, asking in the chat whenever they must act.
 */
export function launchPrompt(playbook: { id: string; title: string }): string {
  return (
    `Run the Church Hub playbook ${playbook.id}, ${playbook.title}. Read it with get_playbook, then follow it step by step: ` +
    'report each step with playbook_progress. Whenever I need to do or decide something, ask me here in the chat ' +
    '(in Claude Code with AskUserQuestion, in Codex as a numbered list: 2 to 4 options, the recommended one first) and wait for my answer.'
  )
}
