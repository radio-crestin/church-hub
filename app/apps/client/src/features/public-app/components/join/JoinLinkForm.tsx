import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { joinPathOf } from '../../utils/joinPathOf'

const BASE = import.meta.env.BASE_URL

/** Joining with the link (or QR code) a church gave: it joins at once, no sign-in needed. */
export function JoinLinkForm() {
  const { t } = useTranslation('churches')
  const [link, setLink] = useState('')
  const [linkInvalid, setLinkInvalid] = useState(false)

  const openLink = (event: React.FormEvent) => {
    event.preventDefault()
    const path = joinPathOf(link, BASE)
    if (!path) return setLinkInvalid(true)
    window.location.assign(path)
  }

  return (
    <form className="space-y-1.5" onSubmit={openLink}>
      <Label htmlFor="join-church-link">{t('join.linkLabel')}</Label>
      <div className="flex gap-2">
        <Input
          id="join-church-link"
          value={link}
          onChange={(event) => {
            setLink(event.target.value)
            setLinkInvalid(false)
          }}
          placeholder={t('join.linkPlaceholder')}
          autoCapitalize="none"
          spellCheck={false}
          className="h-11 text-base md:h-9 md:text-sm"
          aria-invalid={linkInvalid}
          aria-describedby="join-church-link-hint"
          data-testid="join-church-link"
        />
        <Button
          type="submit"
          variant="secondary"
          className="h-11 shrink-0 md:h-9"
          disabled={!link.trim()}
          data-testid="join-church-link-open"
        >
          {t('join.linkOpen')}
        </Button>
      </div>
      <p id="join-church-link-hint" className="text-xs text-fg-hint">
        {linkInvalid ? t('join.linkInvalid') : t('join.linkHint')}
      </p>
    </form>
  )
}
