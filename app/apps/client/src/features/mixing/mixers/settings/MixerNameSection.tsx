import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { useSavedConsoleActions } from '../../hooks/useSavedConsoleActions'
import type { SavedConsole } from '../../types'

interface MixerNameSectionProps {
  saved: SavedConsole
  canSetup: boolean
}

/** What Church Hub calls this mixer. */
export function MixerNameSection({ saved, canSetup }: MixerNameSectionProps) {
  const { t } = useTranslation('mixing')
  const { rename } = useSavedConsoleActions()
  const [name, setName] = useState(saved.name)
  const trimmed = name.trim()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (trimmed && trimmed !== saved.name)
      rename.mutate({ console: saved, name: trimmed })
  }

  return (
    <SettingsSection
      title={t('mixersPage.name')}
      description={t('mixersPage.nameHint')}
      testId="mixer-name"
    >
      <form onSubmit={submit} className="flex max-w-md gap-2">
        <Input
          value={name}
          aria-label={t('mixersPage.name')}
          disabled={!canSetup}
          onChange={(event) => setName(event.target.value)}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={
            !canSetup || !trimmed || trimmed === saved.name || rename.isPending
          }
        >
          {t('mixersPage.save')}
        </Button>
      </form>
    </SettingsSection>
  )
}
