/**
 * `text` with every match of `pattern` (a global regex) removed, again and
 * again until none is left: removing one match can join the text around it
 * into a new one (`<scr<script></script>ipt>`).
 */
export function removeUntilStable(text: string, pattern: RegExp): string {
  let previous: string
  let current = text
  do {
    previous = current
    current = current.replace(pattern, '')
  } while (current !== previous)
  return current
}
