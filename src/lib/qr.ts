// Every QR of the product is drawn here (docs/03 §17.2): ink modules on white, level M.
import 'server-only'
import QRCode from 'qrcode'
import { qrColors } from '@/config/tokens'

/** An `<svg>` without width or height: `QRCard` sizes it. `margin` is the quiet zone in modules. */
export function renderQrSvg(text: string, margin = 4): Promise<string> {
  return QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin, color: qrColors })
}

/** For places that need an image file: PDFs, share cards, Telegram (P6, P7). */
export function renderQrPng(text: string, width = 512, margin = 2): Promise<Buffer> {
  return QRCode.toBuffer(text, { type: 'png', errorCorrectionLevel: 'M', width, margin, color: qrColors })
}
