import { loadZip } from './loadZip'
import { readZipEntry } from './readZipEntry'
import { requireSafeXml } from './requireSafeXml'
import { xmlAttribute } from './xmlAttribute'
import { xmlElements } from './xmlElements'
import { xmlText } from './xmlText'
import { MixingInputError } from '../console/mixingErrors'

/** The first worksheet of an .xlsx workbook as text: one line per row, cells apart by spaces. */
export async function xlsxText(
  data: Uint8Array,
  name: string,
): Promise<string> {
  const zip = await loadZip(data, name)
  const xml = async (path: string) =>
    requireSafeXml(
      new TextDecoder().decode(await readZipEntry(zip, path, name)),
    )
  const shared = zip.file('xl/sharedStrings.xml')
    ? xmlElements(await xml('xl/sharedStrings.xml'), 'si').map((si) =>
        xmlText(si.inner),
      )
    : []
  const [sheet] = Object.keys(zip.files)
    .filter((path) => path.startsWith('xl/worksheets/sheet'))
    .sort()
  if (!sheet) throw new MixingInputError(`${name} has no worksheet`)
  return xmlElements(await xml(sheet), 'row')
    .map((row) =>
      xmlElements(row.inner, 'c')
        .flatMap((cell) => {
          const [v] = xmlElements(cell.inner, 'v')
          if (!v) return []
          if (xmlAttribute(cell.open, 't') !== 's') return [v.inner]
          const text = shared[Number(v.inner.trim())]
          if (text === undefined)
            throw new MixingInputError(`${name}: a cell's text is missing`)
          return [text]
        })
        .join(' '),
    )
    .join('\n')
}
