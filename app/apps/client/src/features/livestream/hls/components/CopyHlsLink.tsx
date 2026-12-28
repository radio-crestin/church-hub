import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** The stream's HLS link, for a player of one's own: few need it, so only a word. */
export function CopyHlsLink({ url }: { url: string }) {
  const { t } = useTranslation('livestream')
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      type="button"
      data-testid="hls-url-copy"
      data-tooltip={url}
      onClick={copy}
      className="cursor-pointer whitespace-nowrap rounded font-medium text-focus hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      {t(copied ? 'broadcast.copied' : 'hls.live.copyLink')}
    </button>
  )
}
