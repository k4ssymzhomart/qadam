import { describe, expect, it } from 'vitest'
import type { DraftValues } from '@/features/works/draft-copy'
import { mergeDraft } from '@/features/works/draft-merge'
import type { WorkLink } from '@/features/works/types'

// Two people have the same draft open: what each of them has done stays, and only the same text needs a decision.
const base: DraftValues = {
  type: 'project',
  title: 'Умная теплица',
  description: 'Датчик включает полив.',
  subject: 'physics',
  tags: ['arduino'],
  links: [],
  visibility: 'school',
  authorDisplay: 'pseudonym',
}
const link = (name: string): WorkLink => ({
  url: `https://github.com/qadam/${name}`,
  label: 'github.com',
  kind: 'repo',
})
const merge = (mine: Partial<DraftValues>, theirs: Partial<DraftValues>, sent: Partial<DraftValues>[] = []) =>
  mergeDraft({ base, sent, mine: { ...base, ...mine }, theirs: { ...base, ...theirs } })
const values = (...args: Parameters<typeof merge>) => merge(...args).values

describe('two versions of a draft', () => {
  it('put the changes of both together', () => {
    expect(merge({ subject: 'biology' }, { description: 'Датчик включает полив и свет.' })).toEqual({
      values: { ...base, subject: 'biology', description: 'Датчик включает полив и свет.' },
      asked: {},
    })
    expect(merge({}, { title: 'Теплица 2.0', tags: [] })).toEqual({
      values: { ...base, title: 'Теплица 2.0', tags: [] },
      asked: {},
    })
    expect(merge({ title: 'Теплица 2.0', tags: [] }, {})).toEqual({
      values: { ...base, title: 'Теплица 2.0', tags: [] },
      asked: {},
    })
  })

  it('keep what each of the two has added to a list, and leave out what either has removed', () => {
    const start = { links: [link('a'), link('b'), link('c')] }
    const lists = (mine: WorkLink[], theirs: WorkLink[]) =>
      mergeDraft({
        base: { ...base, ...start },
        sent: [],
        mine: { ...base, links: mine },
        theirs: { ...base, links: theirs },
      }).values.links
    expect(lists([link('b'), link('c'), link('mine')], [link('a'), link('b'), link('theirs')])).toEqual([
      link('b'),
      link('theirs'),
      link('mine'),
    ])
    expect(values({ tags: ['arduino', 'вода'] }, { tags: ['вода', 'свет'] }).tags).toEqual(['вода', 'свет'])
  })

  it('ask about a text that both have changed, and show mine until somebody has decided', () => {
    const [mine, theirs] = ['Полив по датчику влажности.', 'Датчик включает полив и свет.']
    expect(
      merge({ description: mine, title: 'Моя' }, { description: theirs, title: 'Наша', type: 'research' }),
    ).toEqual({
      values: { ...base, description: mine, title: 'Моя', type: 'research' },
      asked: { description: theirs, title: 'Наша' },
    })
  })

  it.each([
    ['both have written the same', 'Полив и свет.', ' Полив и свет. ', 'Полив и свет.'],
    ['they have emptied it', 'Полив и свет.', '', 'Полив и свет.'],
    ['I have emptied it', ' ', 'Полив и свет.', 'Полив и свет.'],
  ])('ask nothing when %s', (_, mine, theirs, left) => {
    expect(merge({ description: mine }, { description: theirs })).toEqual({
      values: { ...base, description: left },
      asked: {},
    })
  })

  it('take what I have sent without an answer for mine', () => {
    const sent = [{ description: 'Раз', links: [link('a')], tags: ['arduino', 'вода'] }]
    // It has arrived, and since then I have gone on writing, removed the link and written the old tags again
    expect(merge({ description: 'Раз, два' }, sent[0]!, sent)).toEqual({
      values: { ...base, description: 'Раз, два' },
      asked: {},
    })
    // Back to what it was: that is a change of what has arrived
    expect(merge({}, sent[0]!, sent)).toEqual({ values: base, asked: {} })
    // It has not arrived, but somebody else's text has
    expect(merge({ description: 'Раз, два' }, { description: 'Три' }, sent).asked).toEqual({ description: 'Три' })
  })

  it('show a work to nobody whom one of the two has left out', () => {
    expect(values({ visibility: 'public' }, { visibility: 'private' }).visibility).toBe('private')
    expect(values({ visibility: 'private' }, { visibility: 'public' }).visibility).toBe('private')
    expect(values({ authorDisplay: 'name' }, { authorDisplay: 'anonymous' }).authorDisplay).toBe('anonymous')
    expect(values({ visibility: 'public' }, {}).visibility).toBe('public')
    expect(values({}, { visibility: 'public' }).visibility).toBe('public')
  })

  it('let the later choice win where nothing is shown or lost', () => {
    expect(values({ subject: 'biology', type: 'research' }, { subject: 'chemistry' })).toMatchObject({
      subject: 'biology',
      type: 'research',
    })
  })
})
