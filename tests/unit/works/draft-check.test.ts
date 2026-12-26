import { describe, expect, it } from 'vitest'
import { checkDraft } from '@/features/works/draft-check'
import type { AuthorDisplay, WorkForm } from '@/features/works/types'

type Draft = Parameters<typeof checkDraft>[0]
const file = { id: 'f-1' } as WorkForm['files'][number]
const reviewers = [{ id: 'teacher-1', name: 'Гульнара Сериковна', meta: 'биология' }]
const draft = (values: Partial<Draft['values']> = {}, rest: Partial<Omit<Draft, 'values'>> = {}): Draft => ({
  viewerId: 'me',
  values: {
    id: 'w-1',
    type: 'project',
    title: 'Умная теплица',
    description: 'а'.repeat(120),
    subject: 'biology',
    tags: [],
    links: [],
    visibility: 'school',
    authorDisplay: 'name',
    reviewerId: null,
    ...values,
  },
  version: 'v1',
  files: [file],
  signature: { pseudonym: 'qadam-1a2b', name: 'Аружан С.', young: false },
  young: false,
  withOthers: false,
  hackathon: null,
  reviewers,
  ...rest,
})

describe('checkDraft (P4-S5)', () => {
  it('has nothing against a finished draft', () => {
    expect(checkDraft(draft())).toEqual({
      ...{ viewerId: 'me', isAuthor: true, version: 'v1', reviewers, reviewer: null },
      ...{ missing: {}, asksSurname: false },
    })
    expect(checkDraft(draft({}, { signature: null })).isAuthor).toBe(false) // only the author signs
  })

  it('names everything that is still missing, from top to bottom', () => {
    const { missing } = checkDraft(draft({ title: '', description: 'мало', subject: '' }, { files: [] }))
    expect(Object.keys(missing)).toEqual(['title', 'description', 'subject', 'files'])
  })

  it('leaves the last word about a missing file to the server when somebody else may have added one', () => {
    const missing = (withOthers: boolean, title = 'Умная теплица') =>
      Object.keys(checkDraft(draft({ title }, { files: [], withOthers })).missing)
    expect([missing(false), missing(true)]).toEqual([['files'], []])
    expect(missing(true, '')).toEqual(['title', 'files']) // it cannot be sent yet anyway
  })

  it('asks nobody for the subject of final materials', () => {
    expect(Object.keys(checkDraft(draft({ subject: '' })).missing)).toEqual(['subject'])
    const hackathon = { id: 'h-1', title: 'Хакатон' }
    expect(checkDraft(draft({ subject: '' }, { hackathon })).missing).toEqual({})
  })

  it('goes to the teacher who had it before, as long as the school has this teacher', () => {
    expect(checkDraft(draft({ reviewerId: 'teacher-1' })).reviewer).toEqual({
      id: 'teacher-1',
      name: 'Гульнара Сериковна',
    })
    expect(checkDraft(draft({ reviewerId: 'gone' })).reviewer).toBeNull()
  })

  it('wants to hear about the surname only where the page hides it and there are files', () => {
    const link = { url: 'https://github.com/a/b', label: 'github.com', kind: 'repo' } as const
    const asks = (authorDisplay: AuthorDisplay, files = [file]) => {
      const { asksSurname, missing } = checkDraft(draft({ authorDisplay, links: [link] }, { files }))
      expect(missing).toEqual({}) // the box stands in the sheet: it is no hole in the draft
      return asksSurname
    }
    expect([asks('name'), asks('pseudonym'), asks('anonymous'), asks('pseudonym', [])]).toEqual([
      false,
      true,
      true,
      false,
    ])
  })

  it('also of grades 5–8, whose name outsiders never read', () => {
    const asks = (visibility: 'school' | 'public', young: boolean) =>
      checkDraft(draft({ authorDisplay: 'name', visibility }, { young })).asksSurname
    expect([asks('public', true), asks('school', true), asks('public', false)]).toEqual([true, false, false])
  })
})
