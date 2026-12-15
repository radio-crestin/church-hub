import { createFileRoute } from '@tanstack/react-router'

import { LiveTranslationPage } from '../../features/live-translation'
import { warmLiveTranslationPage } from '../../features/live-translation/loaders/warmLiveTranslationPage'

export const Route = createFileRoute('/live-translation/')({
  component: LiveTranslationPage,
  loader: () => warmLiveTranslationPage(),
})
