import { useNavigate } from '@tanstack/react-router'

import { Button } from '~/ui/button/Button'

/** To the Stream source page, where OBS is set up or given back its own. */
export function OpenStreamSourceButton({ label }: { label: string }) {
  const navigate = useNavigate()
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => navigate({ to: '/settings/livestream/source' })}
    >
      {label}
    </Button>
  )
}
