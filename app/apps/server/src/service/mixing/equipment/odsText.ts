import { loadZip } from './loadZip'
import { readZipEntry } from './readZipEntry'
import { requireSafeXml } from './requireSafeXml'
import { xmlAttribute } from './xmlAttribute'
import { xmlElements } from './xmlElements'
import { xmlText } from './xmlText'
import { MixingInputError } from '../console/mixingErrors'

/** The first sheet of an OpenDocument spreadsheet as text: one line per row, cells apart by spaces. */
export async function odsText(data: Uint8Array, name: string): Promise<string> {
  const zip = await loadZip(data, name)
  const content = requireSafeXml(
    new TextDecoder().decode(await readZipEntry(zip, 'content.xml', name)),
  )
  const [sheet] = xmlElements(content, 'table')
  if (!sheet) throw new MixingInputError(`${name} has no table`)
  return xmlElements(sheet.inner, 'table-row')
    .map((row) =>
      xmlElements(row.inner, 'table-cell')
        .flatMap((cell) => {
          const repeated = Number(
            xmlAttribute(cell.open, 'table:number-columns-repeated') ?? '1',
          )
          const value =
            xmlAttribute(cell.open, 'office:value') ??
            xmlText(cell.inner).trim()
          return Array<string>(Math.min(8, Math.max(1, repeated || 1))).fill(
            value,
          )
        })
        .filter((value) => value !== '')
        .join(' '),
    )
    .join('\n')
}
