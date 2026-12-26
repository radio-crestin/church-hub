import type { LibrarySongInput } from '@church-hub/song-formats/library/types'
import { slidesToOpenSongVerses } from '@church-hub/song-formats/slidesToOpenSongVerses'
import { writeOpenSongXml } from '@church-hub/song-formats/writeOpenSongXml'
import { lyricsToSlides } from './lyricsToSlides'
import type { SiteSong } from './readSiteSongs'
import {
  NO_COLLECTION,
  SITE_COLLECTIONS,
  type SiteCollection,
} from './siteCollections'

/** A book the site added since is shown by the name its API gives. */
function collectionOf(song: SiteSong): SiteCollection | null {
  if (song.categoria_simbol === NO_COLLECTION) return null
  return (
    SITE_COLLECTIONS[song.categoria_simbol] ?? {
      kind: 'book',
      name: song.categoria,
    }
  )
}

/** The name of the song's file on the site, by which older imports know it. */
function fileName(url: string | null): string | null {
  if (!url) return null
  return decodeURIComponent(url.split('/').pop() ?? '').trim() || null
}

/** The site marks a song's versions "…_v2" or "…_2": "… (v2)" reads as a title. */
const songTitle = (name: string) => name.trim().replace(/_(v?\d+)$/i, ' ($1)')

/**
 * A song of the site as its shard holds it, by the site's own id (songs
 * imported from its two books carry it), with its book or theme and its
 * number. Null without lyrics: there is nothing to project.
 */
export function siteSongToLibrarySong(song: SiteSong): LibrarySongInput | null {
  const slides = lyricsToSlides(song.descriere ?? '')
  if (slides.length === 0) return null
  const title = songTitle(song.denumire)
  const collection = collectionOf(song)
  const { verses, presentation } = slidesToOpenSongVerses(slides)
  return {
    id: song.id,
    title,
    lyrics: slides.map((slide) => slide.content),
    xml: writeOpenSongXml({
      title,
      fields: {
        book: collection?.kind === 'book' ? collection.name : null,
        theme: collection?.kind === 'theme' ? collection.name : null,
        hymn_number: Number(song.numar) > 0 ? String(Number(song.numar)) : null,
        source_filename: fileName(song.url_fisier),
        presentation,
      },
      verses,
    }),
  }
}
