import { CloudOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { startOverWithoutPc } from '~/features/app-runtime/service/startOver'
import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page/EmptyState'

/**
 * A page of a church's library still empty because its first sync got
 * nowhere (no internet): it goes on by itself once the internet is back,
 * or the user has it start again now.
 */
export function LibraryStuck() {
  const { t } = useTranslation('common')
  return (
    <EmptyState
      icon={CloudOff}
      title={t('libraryStuck.title')}
      hint={t('libraryStuck.hint')}
      testId="library-stuck"
      action={
        <Button
          variant="secondary"
          className="mt-2 max-md:h-11"
          onClick={startOverWithoutPc}
        >
          {t('buttons.retry')}
        </Button>
      }
    />
  )
}
