/** The text of `label` without the field inside it (a label wrapping its Select also holds the shown value). */
function textBeside(label: HTMLElement, field: HTMLElement) {
  return [...label.childNodes]
    .filter((node) => !node.contains(field))
    .map((node) => node.textContent ?? '')
    .join(' ')
    .trim()
}

/**
 * The name of the field a Select fills: its aria-label, the element it is
 * labelled by, or its <label>. Titles the phone's bottom sheet, which
 * covers the field.
 */
export function fieldLabel(
  trigger: HTMLButtonElement | null,
  ariaLabel?: string,
  labelledBy?: string,
): string | undefined {
  if (ariaLabel) return ariaLabel
  if (labelledBy) {
    return document.getElementById(labelledBy)?.textContent?.trim() || undefined
  }
  const label = trigger?.labels?.[0] ?? trigger?.closest('label')
  return (label && trigger && textBeside(label, trigger)) || undefined
}
