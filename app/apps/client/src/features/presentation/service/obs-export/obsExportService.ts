import { saveFile } from '~/utils/saveFile'
import { generateScreenHtml } from './generateScreenHtml'
import type { ExportResult, ScreenExportConfig } from './types'

/**
 * Sanitize filename for file system
 */
function sanitizeFilename(name: string): string {
  return name
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, '_')
    .substring(0, 100)
}

/**
 * Export screen as HTML file for OBS Browser Source
 */
export async function exportScreenHtml(
  config: ScreenExportConfig,
): Promise<ExportResult> {
  const { screenName } = config

  try {
    // Generate HTML content
    const htmlContent = generateScreenHtml(config)
    const sanitizedName = sanitizeFilename(screenName)
    const filename = `${sanitizedName}-screen.html`

    const filePath = await saveFile({
      content: htmlContent,
      defaultFilename: filename,
      filterName: 'HTML',
      extensions: ['html'],
      mimeType: 'text/html',
    })
    if (filePath === null) return { success: false, cancelled: true }
    return { success: true, filePath }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
