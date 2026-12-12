import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { AccessLinkRow } from './AccessLinkRow'
import { useAccessLinks } from '../hooks/useAccessLinks'

const logger = createLogger('access-links')

/** Every access link that still works: copy it again or delete it. */
export function AccessLinkList() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { links, remove } = useAccessLinks()
  const standing = links.data ?? []

  const deleteLink = async (id: string) => {
    try {
      await remove.mutateAsync(id)
      showToast(t('sections.sharing.access.deleted'), 'success')
    } catch (error) {
      logger.error('Access link not deleted', error)
      showToast(t('sections.sharing.access.deleteError'), 'error')
    }
  }

  if (links.isLoading) return null
  if (standing.length === 0) {
    return (
      <p className="text-sm text-fg-hint" data-testid="access-links-empty">
        {t('sections.sharing.page.noAccessLinks')}
      </p>
    )
  }

  return (
    <ul
      className="flex flex-col divide-y divide-line"
      data-testid="access-links"
    >
      {standing.map((link) => (
        <AccessLinkRow
          key={link.id}
          link={link}
          deleting={remove.isPending && remove.variables === link.id}
          onDelete={() => void deleteLink(link.id)}
        />
      ))}
    </ul>
  )
}
