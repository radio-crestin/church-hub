/** What to tell an agent whose text carried marks the server adds itself. */
export function strippedNote(removed: string[]): string {
  return `Dropped "${removed.join(' ')}" from the text: the server adds the date, the topic, the "(replaces …)" note and the author mark itself. Send only the finding.`
}
