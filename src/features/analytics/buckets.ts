/** A number as a range for analytics, never the exact value: `bucket(45, [0, 30, 60])` → "30-59", from 60 on "60+". */
export function bucket(value: number, edges: readonly number[]): string {
  const n = Math.max(edges[0]!, Math.floor(value))
  const i = edges.findLastIndex((edge) => n >= edge)
  const next = edges[i + 1]
  return next === undefined ? `${edges[i]}+` : next - 1 === edges[i] ? `${edges[i]}` : `${edges[i]}-${next - 1}`
}
