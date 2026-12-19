/**
 * What starts a playbook in an agent: Church Hub's sessions have it as a
 * skill (this is what Start says to it); an agent outside Church Hub gets
 * it pasted, and follows it through the playbook tools.
 */
export function launchPrompt(playbook: { id: string; title: string }): string {
  return (
    `Run the Church Hub playbook ${playbook.id}, ${playbook.title}: with its skill if you have it, else read it with get_playbook ` +
    'and follow its howToRun. Report each step with playbook_progress, and ask me with ask_user whenever I need to do or decide something.'
  )
}
