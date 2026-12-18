/** Code safe inside an inline <script>: "</script" would end it early. */
export function inlineScript(code: string): string {
  return code.replace(/<\/(script)/gi, '<\\/$1')
}
