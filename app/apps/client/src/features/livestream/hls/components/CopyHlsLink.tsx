import { Check, Link2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PanelIconButton } from '../../components/stream-panel/PanelIconButton'

/** The stream's HLS link, for a player of one's own. */
export function CopyHlsLink({ url }: { url: string | null }) {
  const { t } = useTranslation('livestream')
  const [copied, setCopied] = useState(false)

  const copy = async (link: string) => {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <PanelIconButton
      icon={copied ? Check : Link2}
      label={t(copied ? 'broadcast.copied' : 'hls.live.copyLink')}
      onClick={url ? () => void copy(url) : undefined}
      testId="hls-url-copy"
    />
  )
}
