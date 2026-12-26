import { FolderPlus, Loader2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isMobile, isTauri } from '~/config'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { pickPath } from '~/utils/pickPath'
import { useAddFolder } from '../hooks'

/** The desktop app's native folder picker: the phone app has none. */
const canPickFolder = () => isTauri() && !isMobile()

export function AddFolderButton() {
  const { t } = useTranslation('music')
  const addFolder = useAddFolder()
  const [isSelecting, setIsSelecting] = useState(false)

  const handleAddFolder = useCallback(async () => {
    if (!canPickFolder()) {
      return
    }

    setIsSelecting(true)
    try {
      const selectedFolder = await pickPath({
        kind: 'folder',
        title: t('folders.addDescription'),
      })

      if (selectedFolder) {
        await addFolder.mutateAsync({ path: selectedFolder })
      }
    } finally {
      setIsSelecting(false)
    }
  }, [addFolder, t])

  const isLoading = isSelecting || addFolder.isPending
  // The folders it reads on this computer are the settings'.
  const mayChooseFolders = usePermissions().hasPermission('settings.edit')
  if (!mayChooseFolders) return null

  return (
    <Button
      onClick={handleAddFolder}
      aria-label={t('folders.add')}
      disabled={isLoading || !canPickFolder()}
      className="shrink-0"
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin md:mr-2" />
      ) : (
        <FolderPlus className="h-4 w-4 md:mr-2" />
      )}
      <span className={PHONE_BAR_LABEL}>{t('folders.add')}</span>
    </Button>
  )
}
