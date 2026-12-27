// The sound of a scan (docs/04 §4.8): off by default, and the only signal besides the picture on an iPhone, which does not
// vibrate for a web page. Two rising notes for green, two low ones for the rest: they differ without looking.

type Note = { hz: number; at: number; for: number }
const GOOD: Note[] = [
  { hz: 880, at: 0, for: 0.12 },
  { hz: 1320, at: 0.13, for: 0.2 },
]
const BAD: Note[] = [
  { hz: 220, at: 0, for: 0.2 },
  { hz: 165, at: 0.26, for: 0.34 },
]
const LOUDNESS = 0.4
const FADE_S = 0.02
/** A phone that lets the page sound only after a touch would otherwise play this result over the next one */
const TOO_LATE_MS = 400

let context: AudioContext | null = null

/** For a tap: a phone lets the page sound only after one, and the answer to a scan comes without. */
export function wakeScanSound(): void {
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') context.resume().catch(() => {})
  } catch {
    // no AudioContext
  }
}

/**
 * One result, one call. Never throws: a phone without sound still has the colour and the words. `within`: how late it may
 * begin; the first sound of a page takes its time, and whoever has just switched it on waits for that.
 */
export async function playScanSound(kind: 'good' | 'bad', within = TOO_LATE_MS): Promise<void> {
  try {
    const asked = performance.now()
    context ??= new AudioContext()
    if (context.state !== 'running') await context.resume()
    if (performance.now() - asked > within) return
    for (const note of kind === 'good' ? GOOD : BAD) {
      const start = context.currentTime + note.at
      const end = start + note.for
      const tone = context.createOscillator()
      const volume = context.createGain()
      tone.type = kind === 'good' ? 'sine' : 'square'
      tone.frequency.value = note.hz
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(LOUDNESS, start + FADE_S)
      volume.gain.setValueAtTime(LOUDNESS, end - FADE_S)
      volume.gain.linearRampToValueAtTime(0, end)
      tone.connect(volume).connect(context.destination)
      tone.start(start)
      tone.stop(end)
    }
  } catch {
    // no AudioContext, or the phone refused
  }
}
