import { useTranslation } from 'react-i18next'

import { useQRCode } from '~/features/users/hooks'
import { useSlideAnimation } from './useSlideAnimation'
import { getFontFamilyStack } from '../../utils/getFontFamilyStack'

interface ScreenShareQrProps {
  /** The live link to encode; none when the screen shows its content. */
  url: string | undefined
  isVisible: boolean
  containerHeight: number
}

/**
 * A screen's live link as a large QR code on black, with a line asking to
 * scan it, over everything the screen draws. It fades in and out like a
 * slide.
 */
export function ScreenShareQr({
  url,
  isVisible,
  containerHeight,
}: ScreenShareQrProps) {
  const { t } = useTranslation('presentation')
  const { qrDataUrl } = useQRCode(url ?? null)
  const layers = useSlideAnimation({
    content: qrDataUrl,
    contentKey: qrDataUrl ?? '',
    isVisible: isVisible && !!qrDataUrl,
  })

  return layers.map(
    (layer) =>
      layer.content && (
        <div
          key={layer.id}
          data-testid={layer.leaving ? undefined : 'screen-share-qr'}
          data-url={layer.leaving ? undefined : url}
          style={{ ...layer.style, gap: containerHeight * 0.04 }}
          className="absolute inset-0 flex flex-col items-center justify-center bg-black"
        >
          <img
            src={layer.content}
            alt={t('screens.shareQr.alt')}
            draggable={false}
            style={{ imageRendering: 'pixelated' }}
            className="h-[62%] max-w-[80%] aspect-square object-contain rounded-[3%]"
          />
          <p
            style={{
              fontSize: containerHeight * 0.055,
              fontFamily: getFontFamilyStack('Fira Sans'),
            }}
            className="px-[5%] text-center font-semibold leading-tight text-white"
          >
            {t('screens.shareQr.caption')}
          </p>
        </div>
      ),
  )
}
