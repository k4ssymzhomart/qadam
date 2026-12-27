import { mockDb, type Answer, type Asked } from '../export/mock-db'

// Rows for the mock of the database, with the filters that the certificate code uses, so that a test says what is stored and
// not what a query answers. RLS and the RPCs themselves are covered by pgTAP (`700`, `710`).
export type Row = Record<string, unknown>

type Filter = (value: unknown, wanted: unknown, last?: unknown) => boolean
const FILTERS: Record<string, Filter> = {
  eq: (value, wanted) => value === wanted,
  neq: (value, wanted) => value !== wanted,
  is: (value, wanted) => (value ?? null) === wanted,
  not: (value, _is, wanted) => (value ?? null) !== wanted,
  gte: (value, wanted) => String(value) >= String(wanted),
  ilike: (value, pattern) => String(value).toLowerCase().includes(String(pattern).slice(1, -1).toLowerCase()),
}
/** `profiles.grade` reads the row that is embedded */
const read = (row: Row, column: string): unknown =>
  column.split('.').reduce<unknown>((value, name) => (value as Row | null | undefined)?.[name], row)

export const left = (rows: Row[], { calls }: Asked): Row[] =>
  rows
    .filter((row) =>
      calls.every(([name, column, ...rest]) => {
        const filter = FILTERS[name]
        return !filter || filter(read(row, column as string), rest[0], rest[1])
      }),
    )
    .slice(0, calls.find(([name]) => name === 'limit')?.[1] as number | undefined)

/** `tables` and `rpcs` may change while a test runs: an RPC can write its row. `refusal` answers instead of the rows. */
export function database(
  tables: Record<string, Row[]>,
  rpcs: Record<string, (args: Row) => Answer>,
  refusal: (asked: Asked) => Answer | null = () => null,
) {
  return mockDb((asked) => {
    if (asked.from.startsWith('rpc:')) return rpcs[asked.from.slice(4)]?.(asked.args as Row) ?? {}
    const refused = refusal(asked)
    if (refused) return refused
    const rows = left(tables[asked.from] ?? [], asked)
    const one = asked.calls.some(([name]) => name === 'maybeSingle' || name === 'single')
    return { data: one ? (rows[0] ?? null) : rows }
  })
}
/** What is selected, for «never asks for» */
export const columnsOf = (asked: Asked[]): string =>
  asked.flatMap(({ calls }) => calls.filter(([name]) => name === 'select').map(([, columns]) => columns)).join(' ')
