import { FeatureRow } from './FeatureRow'
import { usePage } from './PageContext'

/** The library, the Bible and the program: the three things a service runs on. */
export function FeaturesSection() {
  const { features } = usePage().strings
  return (
    <section aria-label={features.label} className="page-x pb-24 md:pb-32">
      <div className="mx-auto flex max-w-[75rem] flex-col gap-20 md:gap-28">
        <FeatureRow
          id="feature-songs"
          title={features.songs.title}
          body={features.songs.body}
          screenshot="songs-list"
          alt={features.songs.alt}
        />
        <FeatureRow
          id="feature-bible"
          title={features.bible.title}
          body={features.bible.body}
          screenshot="bible"
          alt={features.bible.alt}
          flip
        />
        <FeatureRow
          id="feature-programs"
          title={features.programs.title}
          body={features.programs.body}
          screenshot="schedule-song"
          alt={features.programs.alt}
        />
      </div>
    </section>
  )
}
