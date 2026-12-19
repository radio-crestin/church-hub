import type { SongWithSlides } from '~/features/songs/types'
import { generateOpenSongXml } from './generateOpenSongXml'
import type { SaveFormat } from '../types'

function base64ToBytes(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

/** The song as a file in the given format; heavy generators load on demand. */
export async function generateSongFile(
  song: SongWithSlides,
  format: SaveFormat,
): Promise<Uint8Array> {
  switch (format) {
    case 'pptx': {
      const { generatePptxBase64 } = await import('./generatePptx')
      return base64ToBytes(await generatePptxBase64(song))
    }
    case 'pdf': {
      const { generatePdf } = await import('./generatePdf')
      return generatePdf(song)
    }
    case 'docx': {
      const { generateDocx } = await import('./generateDocx')
      return generateDocx(song)
    }
    case 'opensong':
      return new TextEncoder().encode(generateOpenSongXml(song))
  }
}
