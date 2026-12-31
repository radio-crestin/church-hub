import { Tags } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { TopicVerseSource } from '~/features/presentation/types'
import { HideSectionButton } from '~/features/workspace'
import { BibleTopicList } from './BibleTopicList'
import { BibleTopicPassages } from './BibleTopicPassages'
import type { BibleVerse } from '../../types'
import { useBibleTopic, useBibleTopics } from '../hooks/useBibleTopics'
import type { BibleTopic } from '../types'

interface BibleTopicsPanelProps {
  /** The Bible page's translation: the verses are shown in it */
  translationId?: number
  activeVerseId?: number
  /** Presents a topic's verse, drawn with the topic's template */
  onPresentVerse: (verse: BibleVerse, topic: TopicVerseSource) => void
  /** Shows the verse in the Bible, selected but not presented */
  onOpenVerse: (verse: BibleVerse) => void
  onHide?: () => void
}

/**
 * Bible verses by topic: search the topics by their Romanian or English
 * title, open one to read its verses, present them one by one.
 */
export function BibleTopicsPanel({
  translationId,
  activeVerseId,
  onPresentVerse,
  onOpenVerse,
  onHide,
}: BibleTopicsPanelProps) {
  const { t, i18n } = useTranslation('bible')
  const [query, setQuery] = useState('')
  const [openTopic, setOpenTopic] = useState<BibleTopic | null>(null)
  const { data: topics = [], isLoading } = useBibleTopics()
  const topicQuery = useBibleTopic(openTopic?.id ?? null, translationId)

  const readsRomanian = i18n.language.startsWith('ro')
  const titleOf = useCallback(
    (topic: BibleTopic) => (readsRomanian ? topic.titleRo : topic.titleEn),
    [readsRomanian],
  )
  const subtitleOf = useCallback(
    (topic: BibleTopic) => (readsRomanian ? topic.titleEn : topic.titleRo),
    [readsRomanian],
  )

  return (
    <div
      data-testid="bible-topics-panel"
      className="bg-panel rounded-xl border border-line flex flex-col overflow-hidden h-full"
    >
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-line flex-shrink-0">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Tags className="w-4 h-4 text-fg-label" strokeWidth={1.5} />
          <span className="text-sm font-medium text-fg">
            {t('topics.title')}
          </span>
          {topics.length > 0 && (
            <span className="text-xs text-fg-hint">({topics.length})</span>
          )}
        </div>
        {onHide && (
          <HideSectionButton
            title={t('topics.title')}
            onHide={onHide}
            testId="bible-topics-hide"
          />
        )}
      </div>

      {openTopic ? (
        <BibleTopicPassages
          topicId={openTopic.id}
          templateId={topicQuery.data?.templateId ?? openTopic.templateId}
          title={titleOf(openTopic)}
          passages={topicQuery.data?.passages ?? []}
          isLoading={topicQuery.isLoading}
          activeVerseId={activeVerseId}
          onBack={() => setOpenTopic(null)}
          onPresentVerse={onPresentVerse}
          onOpenVerse={onOpenVerse}
        />
      ) : (
        <BibleTopicList
          topics={topics}
          isLoading={isLoading}
          query={query}
          onQueryChange={setQuery}
          titleOf={titleOf}
          subtitleOf={subtitleOf}
          onOpenTopic={setOpenTopic}
        />
      )}
    </div>
  )
}
