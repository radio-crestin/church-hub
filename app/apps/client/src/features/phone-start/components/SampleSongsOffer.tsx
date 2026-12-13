import { useQueryClient } from '@tanstack/react-query'
import { Loader2, Music } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { phoneServerMode } from '~/config'
import { Button } from '~/ui/button'
import { addGuestSampleSongs } from '../service/addGuestSampleSongs'
import { sampleSongsAdded } from '../service/phoneMode'

/**
 * Under a phone guest's empty songs list while the sample songs couldn't
 * come (offline, or none uploaded yet): says so, and tries again.
 */
export function SampleSongsOffer() {
  const { t } = useTranslation('songs')
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  if (phoneServerMode() !== 'guest' || sampleSongsAdded()) return null

  const add = async () => {
    setAdding(true)
    if (await addGuestSampleSongs()) {
      await queryClient.invalidateQueries({ queryKey: ['songs'] })
    }
    setAdding(false)
  }

  return (
    <div className="mt-2 flex flex-col items-center gap-3" role="status">
      <p className="max-w-xs text-sm text-fg-hint">
        {t('sampleSongs.unavailable')}
      </p>
      <Button
        variant="outline"
        disabled={adding}
        onClick={add}
        data-testid="sample-songs-add"
      >
        {adding ? (
          <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />
        ) : (
          <Music strokeWidth={1.5} className="h-4 w-4" />
        )}
        {t('sampleSongs.add')}
      </Button>
    </div>
  )
}
