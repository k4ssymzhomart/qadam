import { describe, expect, it } from 'vitest'
import { categoryKeys, type Category } from '@/config/categories'
import { WORK_SUBJECTS, type WorkSubject } from '@/config/subjects'
import {
  ACHIEVEMENTS,
  committeeHref,
  countFilters,
  emptyCommitteeQuery,
  normalizeCommitteeQuery,
  parseCommitteeQuery,
  serializeCommitteeQuery,
  tidyTerms,
  toRpcArgs,
} from '@/features/committee/filters'
import type { CommitteeQuery } from '@/features/committee/types'
import { Constants } from '@/lib/supabase/types'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'

const SCHOOL = '00000000-0000-4000-a000-0000000000a1'
/** As the page gets it from Next.js: a string, or a list when the name is repeated */
const asRecord = (params: URLSearchParams) =>
  Object.fromEntries(
    [...params.keys()].map((key) => [key, params.getAll(key).length > 1 ? params.getAll(key) : params.get(key)!]),
  )
const read = (address: string) => parseCommitteeQuery(asRecord(new URLSearchParams(address)))
const query = (change: Partial<CommitteeQuery>): CommitteeQuery => ({ ...emptyCommitteeQuery, ...change })

/** The names of the categories in the three languages, as the server brings them */
const names = <Key extends string>(keys: readonly Key[], of: (messages: typeof ru) => Record<Key, string>) =>
  Object.fromEntries(keys.map((key) => [key, [ru, kk as typeof ru, en].map((m) => of(m)[key])])) as Record<
    Key,
    string[]
  >
const directions = names<Category>(categoryKeys, (m) => m.categories)
const subjects = names<WorkSubject>(WORK_SUBJECTS, (m) => m.common.subjects)
const args = (change: Partial<CommitteeQuery>) => toRpcArgs(query(change), directions, subjects)

describe('the address of /committee', () => {
  const chosen = query({
    q: 'вода & Есиль',
    directions: ['ecology', 'it'],
    skills: ['python', 'c#', 'c++', 'рисование & дизайн'],
    topics: ['качество воды'],
    achievements: ['project_defense', 'hackathon'],
    hours: 25,
    gradeMin: 10,
    gradeMax: 11,
    school: SCHOOL,
    page: 3,
  })

  it('goes there and back', () => {
    for (const one of [emptyCommitteeQuery, chosen, query({ gradeMax: 9 }), query({ q: 'я' })]) {
      expect(read(serializeCommitteeQuery(one).toString())).toEqual(one)
      expect(normalizeCommitteeQuery(one)).toEqual(one)
    }
  })

  it('leaves the defaults out and repeats a name for every choice', () => {
    expect(committeeHref(emptyCommitteeQuery)).toBe('/committee')
    expect(committeeHref(query({ directions: ['ecology', 'it'], hours: 10, gradeMin: 9 }))).toBe(
      '/committee?dir=ecology&dir=it&hours=10&gmin=9',
    )
    expect(serializeCommitteeQuery(chosen).getAll('ach')).toEqual(['project_defense', 'hackathon'])
  })

  it('ignores what nobody could have chosen', () => {
    expect(
      read(
        'dir=politics&dir=ecology&dir=ecology&dir=__proto__&ach=diploma&ach=award&ach=award&hours=11&gmin=8&gmax=12&school=binom&page=-1&sort=grade',
      ),
    ).toEqual(query({ directions: ['ecology'], achievements: ['award'] }))
    for (const hours of ['010', '25.0', '1e1', ' 25', '-25', 'NaN', '']) expect(read(`hours=${hours}`).hours).toBeNull()
    for (const page of ['0', '-2', '1.5', '1e3', 'x', '']) expect(read(`page=${page}`).page).toBe(1)
    expect(read('page=99999').page).toBe(20)
    expect(read(`school=${SCHOOL}' or 1=1`).school).toBeNull()
    expect(read(`school=${SCHOOL.toUpperCase()}`).school).toBe(SCHOOL)
    expect(parseCommitteeQuery({})).toEqual(emptyCommitteeQuery)
  })

  it('takes the first of what can be there only once', () => {
    expect(read('q=вода&q=лес&hours=10&hours=50&gmin=9&gmin=11')).toEqual(query({ q: 'вода', hours: 10, gradeMin: 9 }))
  })

  it('keeps the directions and the achievements in the order of the sheet, however they come', () => {
    expect(read('dir=it&dir=ecology&ach=award&ach=project_defense')).toMatchObject({
      directions: ['ecology', 'it'],
      achievements: ['project_defense', 'award'],
    })
    expect([...ACHIEVEMENTS].sort()).toEqual([...Constants.public.Enums.certificate_kind].sort())
  })

  it('puts a range the right way round', () => {
    expect(read('gmin=11&gmax=9')).toMatchObject({ gradeMin: 9, gradeMax: 11 })
    expect(normalizeCommitteeQuery(query({ gradeMin: 11, gradeMax: 10 }))).toMatchObject({ gradeMin: 10, gradeMax: 11 })
  })

  it('tidies the search like every other one, and keeps a single letter for the field', () => {
    expect(read(`q=${encodeURIComponent('  вода \n в  Есиле ')}`).q).toBe('вода в Есиле')
    expect(read(`q=${'я'.repeat(300)}`).q).toBe('я'.repeat(100))
    expect(read('q=я').q).toBe('я')
  })
})

describe('skills and topics', () => {
  it('are kept as the database keeps them: lower case, each once', () => {
    expect(tidyTerms([' Python ', 'PYTHON', 'python\u200B', '#Дизайн', '3D  моделирование'])).toEqual([
      'python',
      'дизайн',
      '3d моделирование',
    ])
    expect(tidyTerms(['C#', 'C++', 'node.js', 'Қазақ тілі'])).toEqual(['c#', 'c++', 'node.js', 'қазақ тілі'])
    expect(tidyTerms(['Эко\u00ADло\u00ADгия'])).toEqual(['экология'])
  })

  it('come several at once when somebody types a list', () => {
    expect(tidyTerms(['python, дизайн;монтаж\nвидео'])).toEqual(['python', 'дизайн', 'монтаж', 'видео'])
    expect(read('skill=python,дизайн&skill=python').skills).toEqual(['python', 'дизайн'])
  })

  it('are never empty, too long or too many', () => {
    expect(tidyTerms(['', ' ', ',', '#', 'я'.repeat(41)])).toEqual([])
    expect(tidyTerms(['я'.repeat(40)])).toHaveLength(1)
    expect(tidyTerms(Array.from({ length: 50 }, (_, i) => `навык ${i}`))).toHaveLength(10)
  })
})

describe('toRpcArgs, what `committee_search` is asked for', () => {
  it('asks for everybody when nothing is chosen: an empty list would find nobody', () => {
    expect(args({})).toEqual({})
    expect(args({ q: ' ' })).toEqual({})
    expect(args({ q: 'я' })).toEqual({}) // the screen says that two characters are needed
    expect(args({ page: 4 })).toEqual({})
  })

  it('looks for a direction by its key and by its name in every language', () => {
    expect(args({ directions: ['ecology'] })).toEqual({ p_topics: ['ecology', 'экология'] })
    expect(args({ directions: ['animals'] }).p_topics).toEqual(['animals', 'животные', 'жануарлар'])
    expect(args({ directions: ['ecology', 'it'] }).p_topics).toEqual([
      'ecology',
      'экология',
      'it',
      'it и роботы',
      'it және робототехника',
      'it & robotics',
    ])
    // Whatever the message files hold: nobody has a tag with a capital or a soft hyphen.
    for (const direction of categoryKeys)
      for (const word of args({ directions: [direction] }).p_topics!) {
        expect(word).toBe(word.toLowerCase().trim())
        expect(word).not.toMatch(/\u00AD/)
        expect(word.length).toBeLessThanOrEqual(40)
      }
  })

  it('looks for a typed topic, and under its key when it is the name of a direction or a subject', () => {
    expect(args({ topics: ['качество воды'] })).toEqual({ p_topics: ['качество воды'] })
    // `works.subject` holds `chemistry`, `profiles.interests` holds `ecology`.
    expect(args({ topics: ['химия'] }).p_topics).toEqual(['химия', 'chemistry'])
    expect(args({ topics: ['экология'] }).p_topics).toEqual(['экология', 'ecology'])
    expect(args({ topics: ['тарих', 'вода'] }).p_topics).toEqual(['тарих', 'history', 'история', 'вода'])
    expect(args({ topics: ['chemistry'] }).p_topics).toEqual(['chemistry', 'химия'])
    expect(toRpcArgs(query({ topics: ['химия'] }), directions).p_topics).toEqual(['химия'])
  })

  it('names nothing twice when directions and topics meet', () => {
    expect(args({ directions: ['ecology'], topics: ['экология', 'вода'] })).toEqual({
      p_topics: ['ecology', 'экология', 'вода'],
    })
  })

  it('passes the other choices as they are', () => {
    expect(
      args({
        q: 'python',
        skills: ['python', 'дизайн'],
        achievements: ['project_defense'],
        hours: 25,
        gradeMin: 10,
        gradeMax: 11,
        school: SCHOOL,
      }),
    ).toEqual({
      p_query: 'python',
      p_skills: ['python', 'дизайн'],
      p_certificate_kinds: ['project_defense'],
      p_min_hours: 25,
      p_grade_min: 10,
      p_grade_max: 11,
      p_school_id: SCHOOL,
    })
    expect(args({ gradeMin: 11 })).toEqual({ p_grade_min: 11 })
    expect(args({ gradeMax: 9 })).toEqual({ p_grade_max: 9 })
  })
})

describe('countFilters', () => {
  it('counts the groups that are chosen, not the search and not the page', () => {
    expect(countFilters(emptyCommitteeQuery)).toBe(0)
    expect(countFilters(query({ q: 'вода', page: 2 }))).toBe(0)
    // «Экология · 10–11 кл. · Защищённый проект» (docs/02 §7.21: «Фильтры 3»)
    expect(
      countFilters(query({ directions: ['ecology'], gradeMin: 10, gradeMax: 11, achievements: ['project_defense'] })),
    ).toBe(3)
    expect(
      countFilters(
        query({
          directions: ['ecology', 'it'],
          skills: ['python'],
          topics: ['вода'],
          achievements: ['award', 'hackathon'],
          hours: 10,
          gradeMax: 9,
          school: SCHOOL,
        }),
      ),
    ).toBe(7)
  })
})
