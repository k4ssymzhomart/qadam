import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** One context for the page, asleep until a tap, as on a phone */
class FakeContext {
  static made: FakeContext[] = []
  state = 'suspended'
  currentTime = 0
  destination = {}
  tones: { hz: number; type: string }[] = []
  resume = vi.fn(async () => {
    this.state = 'running'
  })
  constructor() {
    FakeContext.made.push(this)
  }
  createOscillator() {
    const tone = {
      type: '',
      frequency: { value: 0 },
      start: () => {},
      stop: () => {},
      connect: (next: unknown) => next,
    }
    tone.start = () => void this.tones.push({ hz: tone.frequency.value, type: tone.type })
    return tone
  }
  createGain() {
    const gain = { setValueAtTime() {}, linearRampToValueAtTime() {} }
    return { gain, connect: (next: unknown) => next }
  }
}
const load = () => import('@/components/qr/scan-sound')

beforeEach(() => {
  vi.resetModules()
  FakeContext.made = []
  vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => vi.unstubAllGlobals())

describe('the sound of a scan', () => {
  it('a tap wakes the one context that the results sound through', async () => {
    const { wakeScanSound, playScanSound } = await load()
    wakeScanSound()
    expect(FakeContext.made).toHaveLength(1)
    expect(FakeContext.made[0]!.resume).toHaveBeenCalledTimes(1)
    await Promise.resolve()
    wakeScanSound()
    expect(FakeContext.made[0]!.resume).toHaveBeenCalledTimes(1) // it is awake
    await playScanSound('good')
    await playScanSound('bad')
    expect(FakeContext.made).toHaveLength(1)
    const [low, high, first, second] = FakeContext.made[0]!.tones.map(({ hz }) => hz) as [
      number,
      number,
      number,
      number,
    ]
    expect(high).toBeGreaterThan(low) // green goes up,
    expect(second).toBeLessThan(first) // the rest goes down
    expect(first).toBeLessThan(low)
  })

  it('a sound that begins only with the next scan is not played, but one that was just switched on is', async () => {
    const { playScanSound } = await load()
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 1_000)) // it takes a second to wake up
    await playScanSound('good')
    expect(FakeContext.made[0]!.tones).toEqual([])
    await playScanSound('good', Infinity)
    expect(FakeContext.made[0]!.tones).toHaveLength(2)
    vi.restoreAllMocks()
  })

  it('a phone without sound, or one that refuses, is no error', async () => {
    const { wakeScanSound, playScanSound } = await load()
    vi.stubGlobal('AudioContext', undefined)
    expect(wakeScanSound).not.toThrow()
    await expect(playScanSound('good')).resolves.toBeUndefined()
    vi.stubGlobal(
      'AudioContext',
      class extends FakeContext {
        override resume = vi.fn(async () => {
          throw new DOMException('not allowed', 'NotAllowedError')
        })
      },
    )
    expect(wakeScanSound).not.toThrow()
    await expect(playScanSound('good')).resolves.toBeUndefined()
  })
})
