// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } from 'barcode-detector/ponyfill'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderQrPng, renderQrSvg } from '@/lib/qr'

const ARU = 'qadam:p:seedAruParticipant0001'
const png = (svg: string, width: number) =>
  sharp(Buffer.from(svg)).resize(width, width, { kernel: 'nearest' }).png().toBuffer()
const read = async (image: Buffer) => {
  const codes = await new BarcodeDetector({ formats: ['qr_code'] }).detect(new Blob([new Uint8Array(image)]))
  return codes.map((code) => code.rawValue)
}

// The real decoder with the WASM that the postinstall script put where the scanner asks for it
beforeAll(async () => {
  vi.stubGlobal('DOMRectReadOnly', class {}) // Node has none; the detector reports where a code is with it
  const wasm = await readFile(`public/vendor/zxing/${ZXING_WASM_VERSION}/zxing_reader.wasm`)
  await prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(wasm).buffer }, fireImmediately: true })
})

afterAll(() => vi.unstubAllGlobals())

describe('renderQrSvg (docs/03 §17.2)', () => {
  it('draws ink on white, without a size of its own', async () => {
    const svg = await renderQrSvg(ARU)
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 37 37"/)
    expect(svg).toContain('stroke="#0B0B0F"')
    expect(svg).toContain('fill="#FFFFFF"')
    expect(svg).not.toMatch(/<svg[^>]* (width|height)=/)
    expect(svg).not.toContain(ARU)
  })

  it('is read by the decoder of the scanner', async () => {
    expect(ZXING_WASM_VERSION).toBe('3.1.9')
    const svg = await renderQrSvg(ARU)
    for (const width of [148, 240, 720]) expect(await read(await png(svg, width))).toEqual([ARU])
  })

  it('reads the PNG too', async () => {
    const link = 'https://qadam.example/coupon/AbCdEfGhIjKlMnOpQrSt_-'
    expect(await read(await renderQrPng(link))).toEqual([link])
  })
})
