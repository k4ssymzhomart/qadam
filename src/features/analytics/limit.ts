// A limit in the memory of one instance of the server: cheap, and gone with it. What has to hold for all instances
// together is counted in the table (`perHour` of trackNow).

/** `true` at most `max` times in any `ms` milliseconds. */
export function atMost(max: number, ms: number): (now?: number) => boolean {
  const passed: number[] = []
  return (now = Date.now()) => {
    if (passed.length === max && now - passed[0]! < ms) return false
    if (passed.push(now) > max) passed.shift()
    return true
  }
}
