import { describe, expect, it } from 'vitest'
import { GRADES, missingIn, typedIn, wrongIn } from '@/features/launch/go-fields'
import { launchProfileError, launchProfileForm, LaunchProfileInput } from '@/features/launch/go-schemas'
import ru from '../../../messages/ru.json'

// `/go` looks at its form without zod, before it is sent. What it stops and what the server refuses has to be the same.
const FILLED = { first_name: 'Аружан', last_name: 'Сейтқали', grade: '9', accept_terms: 'on' }
const FIELDS = Object.keys(FILLED) as (keyof typeof FILLED)[]
const formOf = (fields: Record<string, string>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  return form
}
const server = (form: FormData) => {
  const parsed = LaunchProfileInput.safeParse(launchProfileForm(form))
  return parsed.success ? undefined : launchProfileError(parsed.error)
}
/** Every way to leave fields out */
const LEFT_OUT = Array.from({ length: 2 ** FIELDS.length }, (_, n) => FIELDS.filter((_, i) => n & (1 << i)))

describe('the form of /go in the browser and on the server', () => {
  it.each(LEFT_OUT)('without %s %s %s %s both name the same fields, from top to bottom', (...missing) => {
    const left = missing.filter(Boolean)
    const form = formOf(Object.fromEntries(Object.entries(FILLED).filter(([name]) => !left.includes(name as never))))
    expect(missingIn(typedIn(form))).toEqual(left)
    expect(wrongIn(server(form))).toEqual(left)
  })

  it('spaces are no name for either', () => {
    const form = formOf({ ...FILLED, first_name: ' \u00a0 ' })
    expect(missingIn(typedIn(form))).toEqual(['first_name'])
    expect(wrongIn(server(form))).toEqual(['first_name'])
  })

  it('every tile is a grade that the server takes, and there is a tile for each of them', () => {
    const taken = Array.from({ length: 14 }, (_, grade) => grade).filter(
      (grade) => !server(formOf({ ...FILLED, grade: String(grade) })),
    )
    expect([...GRADES]).toEqual(taken)
  })

  it('what was typed stays as it was typed', () => {
    expect(typedIn(formOf({ ...FILLED, last_name: ' Ким ' }))).toEqual({
      first_name: 'Аружан',
      last_name: ' Ким ',
      grade: '9',
      accept_terms: true,
    })
    expect(typedIn(new FormData())).toEqual({ first_name: '', last_name: '', grade: '', accept_terms: false })
  })

  it('nobody is asked for an email address', () => {
    expect(JSON.stringify([ru.launch.go, ru.launch.profile, ru.launch.inapp])).not.toMatch(/почт|e-?mail|парол/i)
  })
})
