/**
 * The sample hymns every new music library starts with: the files in
 * public/sample-hymns, served with the client so the desktop app seeds its
 * library from them (seed-music.ts) and the demo plays them in the page.
 * Their licences and sources: public/sample-hymns/LICENSES.txt, and the
 * credits in Settings. Title, artist and duration as the files' tags read.
 */
export interface SampleHymn {
  filename: string
  title: string
  artist: string
  /** Whole seconds. */
  duration: number
  licence: { name: string; url: string }
  /** The recording's page, where its licence is stated. */
  source: string
}

const PUBLIC_DOMAIN = {
  name: 'Public domain',
  url: 'https://creativecommons.org/publicdomain/mark/1.0/',
}
const CC0 = {
  name: 'CC0 1.0',
  url: 'https://creativecommons.org/publicdomain/zero/1.0/',
}
const CC_BY_SA = {
  name: 'CC BY-SA 4.0',
  url: 'https://creativecommons.org/licenses/by-sa/4.0/',
}

export const SAMPLE_HYMNS: SampleHymn[] = [
  {
    filename: '01-amazing-grace.mp3',
    title: 'Amazing Grace',
    artist: 'United States Air Force Band, Strolling Strings',
    duration: 120,
    licence: PUBLIC_DOMAIN,
    source:
      'https://commons.wikimedia.org/wiki/File:Amazing_Grace_(2004)_-_Strolling_Strings_-_United_States_Air_Force_Band.mp3',
  },
  {
    filename: '02-ein-feste-burg-ist-unser-gott.mp3',
    title: 'Ein feste Burg ist unser Gott',
    artist: 'Wolfgang Kindl',
    duration: 56,
    licence: CC0,
    source:
      'https://commons.wikimedia.org/wiki/File:(Wolfgang_Kindl)_EG_362_Ein_feste_Burg_ist_unser_Gott_(erste_Version).mp3',
  },
  {
    filename: '03-nearer-my-god-to-thee.mp3',
    title: 'Nearer, My God, to Thee',
    artist: 'United States Air Force Band, Concert Band',
    duration: 140,
    licence: PUBLIC_DOMAIN,
    source:
      'https://commons.wikimedia.org/wiki/File:Nearer_My_God_to_Thee_-_Concert_Band_-_United_States_Air_Force_Band.mp3',
  },
  {
    filename: '04-lobe-den-herren.mp3',
    title: 'Lobe den Herren',
    artist: 'Carsten Wiedemann-Hohl',
    duration: 94,
    licence: CC_BY_SA,
    source:
      'https://commons.wikimedia.org/wiki/File:(Carsten_Wiedemann-Hohl)_316_Lobe_den_Herren.mp3',
  },
  {
    filename: '05-silent-night.mp3',
    title: 'Silent Night',
    artist: 'United States Army Chorus',
    duration: 144,
    licence: PUBLIC_DOMAIN,
    source: 'https://commons.wikimedia.org/wiki/File:Silent_Night_(choral).ogg',
  },
  {
    filename: '06-joy-to-the-world.mp3',
    title: 'Joy to the World',
    artist: 'Orthologist',
    duration: 122,
    licence: PUBLIC_DOMAIN,
    source:
      'https://commons.wikimedia.org/wiki/File:Joy_to_the_World_(piano).ogg',
  },
]

/** Where the page fetches a sample hymn's audio. */
export function sampleHymnUrl(filename: string): string {
  return `${import.meta.env.BASE_URL}sample-hymns/${encodeURIComponent(filename)}`
}
