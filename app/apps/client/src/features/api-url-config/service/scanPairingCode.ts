import {
  checkPermissions,
  Format,
  requestPermissions,
  scan,
} from '@tauri-apps/plugin-barcode-scanner'

/**
 * Reads the pairing QR code the computer shows (Settings > Phones) with the
 * phone's camera, live behind the page (`windowed`: the page goes
 * transparent, so its own buttons stay on top); null when the camera is
 * refused. Rejects as cancelled (isScanCancelled) once cancelPairingScan
 * stops it.
 */
export async function scanPairingCode(): Promise<string | null> {
  let permission = await checkPermissions()
  if (permission !== 'granted') permission = await requestPermissions()
  if (permission !== 'granted') return null
  const scanned = await scan({ windowed: true, formats: [Format.QRCode] })
  return scanned.content.trim()
}
