import { useTranslation } from 'react-i18next'

import { useScreens } from '~/features/presentation/hooks/useScreens'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { SharedScreenLinkRow } from './SharedScreenLinkRow'
import { useSharedScreens } from '../hooks/useSharedScreens'

const logger = createLogger('shared-screens')

/** Every live link that still works, of every screen: copy, open or delete. */
export function ScreenLinkList() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { data: screens = [] } = useScreens()
  const { links, unshare } = useSharedScreens()
  const standing = links.data ?? []

  const screenLabel = (screenId: number) => {
    const screen = screens.find((one) => one.id === screenId)
    if (!screen) return ''
    return t('sections.screens.share.screenOption', {
      name: screen.name,
      type: t(`presentation:screens.screenTypes.${screen.type}`),
    })
  }

  const remove = async (id: string) => {
    try {
      await unshare.mutateAsync(id)
      showToast(t('sections.screens.share.deleted'), 'success')
    } catch (error) {
      logger.error('Shared screen link not deleted', error)
      showToast(t('sections.screens.share.deleteError'), 'error')
    }
  }

  if (links.isLoading) return null
  if (standing.length === 0) {
    return (
      <p
        className="text-sm text-fg-hint"
        data-testid="share-screen-links-empty"
      >
        {t('sections.sharing.page.noScreenLinks')}
      </p>
    )
  }

  return (
    <ul
      className="flex flex-col divide-y divide-line"
      data-testid="share-screen-links"
    >
      {standing.map((link) => (
        <SharedScreenLinkRow
          key={link.id}
          link={link}
          screenLabel={screenLabel(link.screenId)}
          deleting={unshare.isPending && unshare.variables === link.id}
          onDelete={() => void remove(link.id)}
        />
      ))}
    </ul>
  )
}
